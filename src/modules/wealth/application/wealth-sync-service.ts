import { randomUUID } from "node:crypto";

import type { AccountParseResult } from "@/modules/account-security/domain/exact-response";
import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import { sessionOf } from "@/modules/wealth/domain/byma-settlement";
import {
  CAFCI_PARSER_VERSION,
  CAFCI_URL,
  parseCafciFunds,
} from "@/modules/wealth/domain/cafci-funds";
import {
  CNV_PARSER_VERSION,
  cnvFilingUrl,
  cnvIssuerUrl,
  filingsToKeep,
  parseCnvIndex,
  parseCnvStatement,
  type CnvStatement,
} from "@/modules/wealth/domain/cnv-statements";
import { DECLARED_ISSUERS } from "@/modules/wealth/domain/declared-issuers";
import {
  fixIssuerUrl,
  parseFixRating,
  type IssuerRating,
} from "@/modules/wealth/domain/fix-rating";
import { idleTermAt, type RepoRate } from "@/modules/wealth/domain/idle-cash";
import {
  ACTIVITY_DAYS,
  FIXED_INCOME_PANELS,
  followedIssues,
  keepsQuote,
  type FixedIncomePanel,
  type StoredQuote,
} from "@/modules/wealth/domain/fixed-income-catalog";
import {
  IOL_SHEET_PARSER_VERSION,
  parseIolSheet,
} from "@/modules/wealth/domain/iol-instrument-sheet";
import {
  adoptStoredMovements,
  IOL_MCP_PARSER_VERSION,
  IOL_MCP_REPO_PARSER_VERSION,
  IOL_MCP_URL,
  mcpCallBody,
  parseMcpAccessMode,
  parseMcpActivities,
  parseMcpHistory,
  parseMcpPortfolio,
  parseMcpRepoRate,
  type IolMcpTool,
} from "@/modules/wealth/domain/iol-mcp";
import {
  IOL_PANEL_PARSER_VERSION,
  parseIolPanel,
} from "@/modules/wealth/domain/iol-panel";
import { planMovementRevisions } from "@/modules/wealth/domain/iol-movements";
import {
  buenosAiresDay,
  issuerDue,
  partDue,
  sheetDue,
  WEALTH_PARTS,
  type WealthPart,
} from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
} from "@/modules/wealth/domain/wealth-instrument";

import type {
  StoredSheet,
  WealthAccountStore,
  WealthSyncRun,
  WealthWrite,
} from "./wealth-account-store";

/**
 * Pone al día las cuentas de a un paso (`wealth-sync-2.5.0`, ADR 0093): cada
 * llamada lee **una** parte de **un** titular y dice si falta más. La página
 * repite y se vuelve a leer entre paso y paso, así la cartera aparece antes que
 * la historia. Primero la foto de todas las cuentas; después lo demás.
 *
 * La cuenta se lee por el MCP, y antes de cada parte se le pregunta en qué modo está
 * el acceso: en «Automático» o en uno desconocido no se lee nada. Las fichas van por la API,
 * con la sesión de cualquiera que esté conectado ahí: no son de nadie. Por ahí
 * van también los tres paneles de renta fija, y con ellos se piden las fichas de lo
 * que más opera (`fixed-income-catalog`).
 *
 * Los fondos de CAFCI y la tasa de caución tampoco son de nadie: los lee el primer
 * titular conectado (`F16-08`). También los emisores, uno por paso (`F16-06`): su
 * índice en la CNV, los balances que falten y su página en FIX.
 *
 * Los pedidos van de a uno y separados por un segundo. Una parte que falla queda
 * registrada con su código y no frena a las otras.
 */
export const WEALTH_SYNC_VERSION = "wealth-sync-2.5.0";

const API = "https://api.iolinversiones.com/broker";
const SPACING_MS = 1_000;
const CLAIM_MS = 120_000;
/** IOL no publica patrimonio de más de un año atrás. */
const HISTORY_DAYS = 364;
const HISTORY_OVERLAP_DAYS = 7;
/**
 * Diez años entran en una llamada: cada lectura compara la historia entera. Una
 * ventana guardada sólo la alarga; una más corta, de la API, no la recorta.
 */
const MOVEMENT_FIRST_DAYS = 3_652;
const SHEETS_PER_STEP = 10;

const PARSER_VERSION: Record<WealthPart, string> = {
  account: IOL_MCP_PARSER_VERSION,
  history: IOL_MCP_PARSER_VERSION,
  movements: IOL_MCP_PARSER_VERSION,
  sheets: IOL_SHEET_PARSER_VERSION,
  panel: IOL_PANEL_PARSER_VERSION,
  funds: CAFCI_PARSER_VERSION,
  repos: IOL_MCP_REPO_PARSER_VERSION,
  issuers: CNV_PARSER_VERSION,
};

const PANEL_QUERY: Record<FixedIncomePanel, string> = {
  notes:
    "asset_type=obligaciones_negociables&panel=argobligacionesnegociablestodas",
  bonds: "asset_type=bonos&panel=argbonostodos",
  bills: "asset_type=letras&panel=argletrastodas",
};

export type WealthSyncDependencies = {
  readonly egress: EgressFetch;
  readonly store: WealthAccountStore;
  readonly now: () => string;
  readonly newId?: () => string;
  readonly sleep?: (ms: number) => Promise<void>;
  /**
   * Emisiones de renta fija que se siguen y no están en estas cuentas (`F17-03`): sus
   * fichas dicen qué pagan y cuándo.
   */
  readonly alsoHeld?: () => Promise<readonly string[]>;
};

export type WealthSyncStep =
  /** Nada que pedir. */
  | { readonly state: "fresh" }
  /** Otra pestaña está leyendo lo único que falta. */
  | { readonly state: "busy" }
  | {
      readonly state: "stepped";
      readonly holderId: string;
      readonly part: WealthPart;
      readonly outcome: "succeeded" | "failed" | "quarantined";
      readonly code: string | null;
    };

class PartFailure extends Error {
  constructor(
    readonly code: string,
    readonly status: "failed" | "quarantined" = "failed",
  ) {
    super(code);
    this.name = "PartFailure";
  }
}

/** Un código cerrado; el mensaje de un error podría citar algo. */
function failureCode(error: unknown): string {
  if (error instanceof PartFailure) return error.code;
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (/^[a-z0-9_]{1,64}$/u.test(code)) return code;
  }
  return "unexpected";
}

type Task = { readonly holderId: string; readonly part: WealthPart };

async function dueTasks(
  { store, alsoHeld }: Pick<WealthSyncDependencies, "store" | "alsoHeld">,
  holderIds: readonly string[],
  sheetsVia: string | null,
  reads: { readonly funds: boolean; readonly issuers: boolean },
  now: string,
  retryBefore: string | null,
): Promise<{
  readonly tasks: Task[];
  readonly symbols: Map<string, string[]>;
}> {
  const tasks: Task[] = [];
  const symbols = new Map<string, string[]>();
  const readable = new Set(holderIds);
  const everyone = new Set(
    sheetsVia === null ? holderIds : [...holderIds, sheetsVia],
  );
  for (const holderId of everyone) {
    const state = await store.readState(holderId);
    const last = (part: WealthPart) => {
      const attempt = state.attempts[part] ?? null;
      return retryBefore !== null &&
        attempt !== null &&
        attempt.status !== "succeeded" &&
        Date.parse(attempt.finishedAt) <= Date.parse(retryBefore)
        ? null
        : attempt;
    };
    for (const part of ["account", "history", "movements"] as const) {
      if (!readable.has(holderId)) break;
      if (partDue(part, last(part), now)) tasks.push({ holderId, part });
    }
    if (holderId === holderIds[0]) {
      for (const part of ["funds", "repos"] as const) {
        if (part === "funds" && !reads.funds) continue;
        if (partDue(part, last(part), now)) tasks.push({ holderId, part });
      }
      const attempt = last("issuers");
      const waits =
        attempt !== null &&
        attempt.status !== "succeeded" &&
        !partDue("account", attempt, now);
      if (reads.issuers && !waits) {
        const checks = new Map(
          (await store.listIssuers()).map(({ check }) => [check.cuit, check]),
        );
        const due = DECLARED_ISSUERS.find(({ cuit }) => {
          const check = checks.get(cuit);
          if (check === undefined || check.outdated) return true;
          const retried =
            check.code !== null &&
            retryBefore !== null &&
            Date.parse(check.checkedAt) <= Date.parse(retryBefore);
          return retried || issuerDue(check, now);
        });
        if (due !== undefined) {
          tasks.push({ holderId, part: "issuers" });
          symbols.set("issuer", [due.cuit]);
        }
      }
    }

    if (sheetsVia === null) continue;
    if (holderId === sheetsVia && partDue("panel", last("panel"), now)) {
      tasks.push({ holderId, part: "panel" });
    }
    const issues = [
      ...new Set([
        ...(state.snapshot?.positions ?? [])
          .filter((position) => isFixedIncome(assetClassOf(position)))
          .map(issueSymbolOf),
        ...(holderId === sheetsVia
          ? [
              ...((await alsoHeld?.()) ?? []),
              ...followedIssues(
                await store.readQuoteBoard(
                  subtractDays(buenosAiresDay(now), ACTIVITY_DAYS),
                ),
              ),
            ]
          : []),
      ]),
    ].filter((symbol) => /^[A-Z0-9_]{1,32}$/u.test(symbol));
    if (issues.length === 0) continue;
    const checked = new Map(
      (await store.listSheets(issues)).map((row) => [
        row.symbol,
        row.outdated ? null : row.checkedAt,
      ]),
    );
    const due = issues.filter((symbol) =>
      sheetDue(checked.get(symbol) ?? null, now),
    );
    const attempt = last("sheets");
    const failedLately =
      attempt !== null &&
      attempt.status !== "succeeded" &&
      !partDue("account", attempt, now);
    if (due.length > 0 && !failedLately) {
      tasks.push({ holderId, part: "sheets" });
      symbols.set(holderId, due.slice(0, SHEETS_PER_STEP));
    }
  }
  tasks.sort(
    (a, b) => WEALTH_PARTS.indexOf(a.part) - WEALTH_PARTS.indexOf(b.part),
  );
  return { tasks, symbols };
}

export async function stepWealthSync(
  dependencies: WealthSyncDependencies,
  input: {
    /** Sólo titulares con una conexión que sirve por el MCP. */
    readonly holderIds: readonly string[];
    /** Un titular con la sesión de la API abierta; sin nadie, no hay fichas. */
    readonly sheetsVia: string | null;
    /** Los derechos de CAFCI lo permiten. */
    readonly readsFunds: boolean;
    /** Los de la CNV y FIX. */
    readonly readsIssuers: boolean;
    /**
     * Vuelve a pedir, sin esperar, lo que falló hasta este instante. Es un
     * instante y no un «sí» para que repetir el paso no repita la misma falla.
     */
    readonly retryBefore: string | null;
  },
): Promise<WealthSyncStep> {
  const { store } = dependencies;
  const startedAt = dependencies.now();
  const { tasks, symbols } = await dueTasks(
    dependencies,
    input.holderIds,
    input.sheetsVia,
    { funds: input.readsFunds, issuers: input.readsIssuers },
    startedAt,
    input.retryBefore,
  );
  if (tasks.length === 0) return { state: "fresh" };

  const claimedUntil = new Date(Date.parse(startedAt) + CLAIM_MS).toISOString();
  let task: Task | null = null;
  for (const candidate of tasks) {
    if (await store.claim(candidate.holderId, startedAt, claimedUntil)) {
      task = candidate;
      break;
    }
  }
  if (task === null) return { state: "busy" };

  const { holderId, part } = task;
  const client = createClient(dependencies, holderId, input.sheetsVia);
  const run = (
    status: WealthSyncRun["status"],
    code: string | null,
  ): WealthSyncRun => ({
    runId: (dependencies.newId ?? randomUUID)(),
    part,
    startedAt,
    finishedAt: dependencies.now(),
    requests: client.requests(),
    status,
    code,
    parserVersion: PARSER_VERSION[part],
  });

  let write: WealthWrite;
  try {
    write = await READERS[part]({
      client,
      store,
      holderId,
      now: startedAt,
      symbols: symbols.get(part === "issuers" ? "issuer" : holderId) ?? [],
    });
  } catch (error) {
    const code = failureCode(error);
    const status = error instanceof PartFailure ? error.status : "failed";
    await store.fail(holderId, claimedUntil, run(status, code));
    return { state: "stepped", holderId, part, outcome: status, code };
  }
  const written = await store.complete(
    holderId,
    claimedUntil,
    run("succeeded", null),
    write,
  );
  return written
    ? { state: "stepped", holderId, part, outcome: "succeeded", code: null }
    : { state: "busy" };
}

type Client = {
  requests(): number;
  /** Una ficha por la API. */
  getSheet(symbol: string): Promise<HttpReply>;
  getPanel(panel: FixedIncomePanel): Promise<HttpReply>;
  /** La planilla pública de CAFCI: va sin titular ni credencial. */
  getFunds(): Promise<HttpReply>;
  /** Una página pública de la CNV o de FIX, también sin credencial. */
  getPage(
    sourceId: "cnv-emisoras" | "fix-scr",
    url: string,
  ): Promise<HttpReply>;
  /** Una herramienta de lectura del MCP. */
  call<T>(
    tool: IolMcpTool,
    args: Readonly<Record<string, string | number>>,
    parse: (body: Uint8Array) => AccountParseResult<T>,
  ): Promise<T>;
};

type HttpReply = { readonly status: number; readonly body: Uint8Array };

/** El pedido al MCP, igual al conectar y al leer. */
export async function callIolMcp(
  egress: EgressFetch,
  subject: string,
  body: Uint8Array,
): Promise<HttpReply> {
  const response = await egress({
    sourceId: "iol-mcp",
    url: IOL_MCP_URL,
    method: "POST",
    body,
    contentType: "application/json",
    accept: "application/json, text/event-stream",
    credentialSubject: subject,
  });
  return { status: response.status, body: response.body };
}

function createClient(
  dependencies: WealthSyncDependencies,
  holderId: string,
  sheetsVia: string | null,
): Client {
  const sleep =
    dependencies.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let requests = 0;
  let modeAccepted = false;
  const pace = async () => {
    if (requests > 0) await sleep(SPACING_MS);
    requests += 1;
  };
  const request: Client["call"] = async (tool, args, parse) => {
    await pace();
    const { status, body } = await callIolMcp(
      dependencies.egress,
      holderId,
      mcpCallBody(tool, args),
    );
    if (status !== 200) throw new PartFailure(`http_${status}`);
    return unwrap(parse(body));
  };
  const getFromApi = async (path: string): Promise<HttpReply> => {
    if (sheetsVia === null) throw new PartFailure("credential_missing");
    await pace();
    const response = await dependencies.egress({
      sourceId: "iol-api",
      url: `${API}/${path}`,
      accept: "application/json",
      credentialSubject: sheetsVia,
    });
    return { status: response.status, body: response.body };
  };
  return {
    requests: () => requests,
    getSheet: (symbol) => getFromApi(`assets/${symbol}/fixed-income`),
    getPanel: (panel) =>
      getFromApi(
        `market-data/screener?country=AR&${PANEL_QUERY[panel]}&term=T1`,
      ),
    async getFunds() {
      await pace();
      const response = await dependencies.egress({
        sourceId: "cafci-planilla",
        url: CAFCI_URL,
        accept:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      return { status: response.status, body: response.body };
    },
    async getPage(sourceId, url) {
      await pace();
      const response = await dependencies.egress({
        sourceId,
        url,
        accept: "text/html",
      });
      return { status: response.status, body: response.body };
    },
    async call(tool, args, parse) {
      if (!modeAccepted) {
        const mode = await request("get_access_mode", {}, parseMcpAccessMode);
        if (mode === "refused") throw new PartFailure("access_mode_refused");
        modeAccepted = true;
      }
      return request(tool, args, parse);
    },
  };
}

function unwrap<T>(parsed: AccountParseResult<T>): T {
  if (parsed.ok) return parsed.value;
  throw partFailure(parsed);
}

function partFailure(
  parsed: Extract<AccountParseResult<unknown>, { ok: false }>,
): PartFailure {
  const path = parsed.path?.toLowerCase().replace(/\[\d+\]/gu, "") ?? "";
  // El camino de claves va en el código: es lo que hay que mirar, sin valores.
  return new PartFailure(
    (path === "" ? parsed.code : `${parsed.code}:${path}`)
      .replace(/[^a-z0-9_:.-]/gu, "_")
      .slice(0, 64),
  );
}

type Reader = (context: {
  readonly client: Client;
  readonly store: WealthAccountStore;
  readonly holderId: string;
  readonly now: string;
  readonly symbols: readonly string[];
}) => Promise<WealthWrite>;

const READERS: Record<WealthPart, Reader> = {
  async account({ client, now }) {
    const portfolio = await client.call(
      "get_portfolio",
      { country: "argentina", currency: "ARS" },
      parseMcpPortfolio,
    );
    return {
      part: "account",
      snapshot: {
        on: buenosAiresDay(now),
        capturedAt: now,
        balances: portfolio.balances,
        positions: portfolio.positions,
        reportedPositionsArs: portfolio.positionsArs,
        // El MCP no da el resultado del día con el que se conciliaba.
        performance: null,
      },
    };
  },

  async history({ client, store, holderId, now }) {
    const today = buenosAiresDay(now);
    const { lastDay } = await store.readState(holderId);
    const oldest = subtractDays(today, HISTORY_DAYS);
    const overlap =
      lastDay === null
        ? oldest
        : subtractDays(lastDay.date, HISTORY_OVERLAP_DAYS);
    const history = await client.call(
      "get_aum_evolution",
      {
        from_date: overlap > oldest ? overlap : oldest,
        // Sólo días cerrados.
        to_date: subtractDays(today, 1),
        country: "ARG",
      },
      parseMcpHistory,
    );
    return { part: "history", days: history.days };
  },

  async movements({ client, store, holderId, now }) {
    const today = buenosAiresDay(now);
    const window = await store.readMovementWindow(holderId);
    const tenYears = subtractDays(today, MOVEMENT_FIRST_DAYS);
    const historyFrom =
      window !== null && window.historyFrom < tenYears
        ? window.historyFrom
        : tenYears;
    const fetched = await client.call(
      "get_activities",
      { start_date: historyFrom, end_date: today },
      parseMcpActivities,
    );
    const stored = await store.listMovements(holderId, historyFrom);
    const plan = planMovementRevisions({
      stored,
      fetched: adoptStoredMovements(
        fetched,
        stored
          .filter((row) => row.state === "recorded")
          .map((row) => row.movement),
      ),
      from: historyFrom,
      to: today,
    });
    if (plan.massWithdrawal) {
      throw new PartFailure("mass_change_guard", "quarantined");
    }
    return {
      part: "movements",
      revisions: plan.revisions,
      historyFrom,
      checkedThrough: today,
    };
  },

  async sheets({ client, now, symbols }) {
    const sheets: StoredSheet[] = [];
    let failure: PartFailure | null = null;
    for (const symbol of symbols) {
      const { status, body } = await client.getSheet(symbol);
      if (status === 404) {
        sheets.push({ symbol, sheet: null, checkedAt: now, outdated: false });
        continue;
      }
      if (status !== 200) throw new PartFailure(`http_${status}`);
      const parsed = parseIolSheet(body, symbol);
      if (parsed.ok) {
        sheets.push({
          symbol,
          sheet: parsed.value,
          checkedAt: now,
          outdated: false,
        });
      } else {
        failure ??= partFailure(parsed);
      }
    }
    // Una ficha ilegible no se lleva a las demás: queda pendiente y, sola, falla.
    if (sheets.length === 0 && failure !== null) throw failure;
    return { part: "sheets", sheets };
  },

  async funds({ client }) {
    const { status, body } = await client.getFunds();
    if (status !== 200) throw new PartFailure(`http_${status}`);
    return { part: "funds", funds: unwrap(parseCafciFunds(body)) };
  },

  async repos({ client, now }) {
    // La lista de plazos de IOL ofrece días que no liquidan, sin tasa.
    const { days, until } = idleTermAt(now);
    const rates: RepoRate[] = [];
    for (const currency of ["ARS", "USD"] as const) {
      rates.push(
        await client.call(
          "get_caucion_rate",
          { days, currency, caucion_type: "colocadora" },
          (body) =>
            parseMcpRepoRate(body, {
              currency,
              days,
              dueOn: until,
              capturedAt: now,
            }),
        ),
      );
    }
    return { part: "repos", rates };
  },

  async issuers({ client, store, now, symbols }) {
    const issuer = DECLARED_ISSUERS.find(({ cuit }) => cuit === symbols[0])!;
    const stored = (await store.listIssuers()).find(
      ({ check }) => check.cuit === issuer.cuit,
    );
    const known = new Set(
      stored === undefined || stored.check.outdated
        ? []
        : stored.statements.map(({ number }) => number),
    );
    let code: string | null = null;
    /** Lo de un emisor no frena a los demás; una fuente apagada o sin cuota, sí. */
    const attempt = async <T>(read: () => Promise<T>): Promise<T | null> => {
      try {
        return await read();
      } catch (error) {
        const failed = failureCode(error);
        if (failed === "source_disabled" || failed.includes("budget")) {
          throw error;
        }
        code ??= failed;
        return null;
      }
    };
    const page = async (
      sourceId: "cnv-emisoras" | "fix-scr",
      url: string,
    ): Promise<Uint8Array> => {
      const { status, body } = await client.getPage(sourceId, url);
      if (status !== 200) throw new PartFailure(`http_${status}`);
      return body;
    };

    const index = await attempt(async () =>
      unwrap(
        parseCnvIndex(
          await page("cnv-emisoras", cnvIssuerUrl(issuer.cuit)),
          issuer.cuit,
        ),
      ),
    );
    const statements: CnvStatement[] = [];
    for (const filing of filingsToKeep(index?.filings ?? [])) {
      if (known.has(filing.number)) continue;
      const statement = await attempt(async () =>
        unwrap(
          parseCnvStatement(
            await page("cnv-emisoras", cnvFilingUrl(filing.id)),
            filing,
          ),
        ),
      );
      if (statement !== null) statements.push(statement);
    }
    const { fix } = issuer;
    const rating: IssuerRating | null =
      fix === null
        ? null
        : await attempt(async () =>
            unwrap(
              parseFixRating(
                await page("fix-scr", fixIssuerUrl(fix.id)),
                fix.name,
              ),
            ),
          );
    return {
      part: "issuers",
      check: {
        cuit: issuer.cuit,
        checkedAt: now,
        code,
        misdated: index?.misdated ?? stored?.check.misdated ?? 0,
      },
      statements,
      rating,
    };
  },

  async panel({ client, now }) {
    const session = sessionOf(now);
    const quotes: StoredQuote[] = [];
    for (const panel of FIXED_INCOME_PANELS) {
      const { status, body } = await client.getPanel(panel);
      if (status !== 200) throw new PartFailure(`http_${status}`);
      for (const quote of unwrap(parseIolPanel(body))) {
        if (keepsQuote(quote)) {
          quotes.push({ ...quote, panel, session, capturedAt: now });
        }
      }
    }
    if (quotes.length === 0) throw new PartFailure("empty_panel");
    return { part: "panel", quotes };
  },
};
