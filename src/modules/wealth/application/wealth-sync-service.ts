import { randomUUID } from "node:crypto";

import type { AccountParseResult } from "@/modules/account-security/domain/exact-response";
import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  IOL_ACCOUNT_PARSER_VERSION,
  parseIolBalances,
  parseIolHistory,
  parseIolPerformance,
  parseIolPositions,
} from "@/modules/wealth/domain/iol-account";
import {
  IOL_SHEET_PARSER_VERSION,
  parseIolSheet,
} from "@/modules/wealth/domain/iol-instrument-sheet";
import {
  IOL_MOVEMENTS_PARSER_VERSION,
  parseIolActivities,
  parseIolOperations,
  planMovementRevisions,
  type IolMovement,
} from "@/modules/wealth/domain/iol-movements";
import {
  buenosAiresDay,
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
 * Pone al día las cuentas de a un paso (`wealth-sync-1.1.0`, ADR 0093): cada
 * llamada lee **una** parte de **un** titular y dice si falta más. La página
 * repite y se vuelve a leer entre paso y paso, así la cartera aparece antes que
 * la historia. Primero la foto de todas las cuentas; después lo demás.
 *
 * Los pedidos van de a uno y separados por un segundo. Una parte que falla queda
 * registrada con su código y no frena a las otras.
 */
export const WEALTH_SYNC_VERSION = "wealth-sync-1.1.0";

const API = "https://api.iolinversiones.com/broker";
const SPACING_MS = 1_000;
const CLAIM_MS = 120_000;
/** IOL no publica patrimonio de más de un año atrás. */
const HISTORY_DAYS = 364;
const HISTORY_OVERLAP_DAYS = 7;
const MOVEMENT_WINDOW_DAYS = 364;
const MOVEMENT_MAX_WINDOWS = 10;
/** Una operación cambia mientras liquida: se vuelve a mirar este tramo. */
const MOVEMENT_OVERLAP_DAYS = 21;
const SHEETS_PER_STEP = 10;

const PARSER_VERSION: Record<WealthPart, string> = {
  account: IOL_ACCOUNT_PARSER_VERSION,
  history: IOL_ACCOUNT_PARSER_VERSION,
  movements: IOL_MOVEMENTS_PARSER_VERSION,
  sheets: IOL_SHEET_PARSER_VERSION,
};

export type WealthSyncDependencies = {
  readonly egress: EgressFetch;
  readonly store: WealthAccountStore;
  readonly now: () => string;
  readonly newId?: () => string;
  readonly sleep?: (ms: number) => Promise<void>;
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
  store: WealthAccountStore,
  holderIds: readonly string[],
  now: string,
  retryBefore: string | null,
): Promise<{
  readonly tasks: Task[];
  readonly symbols: Map<string, string[]>;
}> {
  const tasks: Task[] = [];
  const symbols = new Map<string, string[]>();
  for (const holderId of holderIds) {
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
      if (partDue(part, last(part), now)) tasks.push({ holderId, part });
    }

    const issues = [
      ...new Set(
        (state.snapshot?.positions ?? [])
          .filter((position) => isFixedIncome(assetClassOf(position)))
          .map(issueSymbolOf)
          .filter((symbol) => /^[A-Z0-9_]{1,32}$/u.test(symbol)),
      ),
    ];
    if (issues.length === 0) continue;
    const checked = new Map(
      (await store.listSheets(issues)).map((row) => [
        row.symbol,
        row.checkedAt,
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
    /** Sólo titulares con una conexión que sirve. */
    readonly holderIds: readonly string[];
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
    store,
    input.holderIds,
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
  const client = createClient(dependencies, holderId);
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
      symbols: symbols.get(holderId) ?? [],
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
  get(path: string): Promise<{ status: number; body: Uint8Array }>;
  read<T>(
    path: string,
    parse: (body: Uint8Array) => AccountParseResult<T>,
  ): Promise<T>;
};

function createClient(
  dependencies: WealthSyncDependencies,
  holderId: string,
): Client {
  const sleep =
    dependencies.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let requests = 0;
  const get: Client["get"] = async (path) => {
    if (requests > 0) await sleep(SPACING_MS);
    requests += 1;
    const response = await dependencies.egress({
      sourceId: "iol-api",
      url: `${API}${path}`,
      accept: "application/json",
      credentialSubject: holderId,
    });
    return { status: response.status, body: response.body };
  };
  return {
    requests: () => requests,
    get,
    async read(path, parse) {
      const { status, body } = await get(path);
      if (status !== 200) {
        const fields = status === 400 ? rejectedFields(body) : [];
        throw new PartFailure(
          [`http_${status}`, ...fields].join(":").slice(0, 64),
        );
      }
      return unwrap(parse(body));
    },
  };
}

/** Qué parámetros rechazó IOL (`{"errors":{"From":[…]}}`), sin su mensaje. */
function rejectedFields(body: Uint8Array): readonly string[] {
  try {
    const envelope = JSON.parse(new TextDecoder().decode(body)) as {
      error?: { message?: unknown } | null;
    };
    const detail = JSON.parse(String(envelope.error?.message)) as {
      errors?: object;
    };
    return Object.keys(detail.errors ?? {})
      .map((field) => field.toLowerCase())
      .filter((field) => /^[a-z_]{1,24}$/u.test(field));
  } catch {
    return [];
  }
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
    const balances = await client.read(
      "/accounts/AR/balances",
      parseIolBalances,
    );
    const positions = await client.read(
      "/accounts/AR/positions?valuation_currency=ARS",
      parseIolPositions,
    );
    // Sólo sirve para conciliar: si no viene, la cartera se lee igual.
    const performance = await client
      .read(
        "/accounts/AR/portfolio/performance?currency=ars",
        parseIolPerformance,
      )
      .catch((error: unknown) => {
        if (error instanceof PartFailure) return null;
        throw error;
      });
    return {
      part: "account",
      snapshot: {
        on: buenosAiresDay(now),
        capturedAt: now,
        balances,
        positions: positions.positions,
        reportedPositionsArs: positions.totalMarketValue,
        performance,
      },
    };
  },

  async history({ client, store, holderId, now }) {
    const today = buenosAiresDay(now);
    // Sólo días cerrados: con el de hoy adentro, IOL contesta 400.
    const yesterday = subtractDays(today, 1);
    const { lastDay } = await store.readState(holderId);
    const oldest = subtractDays(today, HISTORY_DAYS);
    const overlap =
      lastDay === null
        ? oldest
        : subtractDays(lastDay.date, HISTORY_OVERLAP_DAYS);
    const from = overlap > oldest ? overlap : oldest;
    const history = await client.read(
      `/accounts/AR/portfolio/history?start_date=${from}&end_date=${yesterday}`,
      parseIolHistory,
    );
    return { part: "history", days: history.days };
  },

  async movements({ client, store, holderId, now }) {
    const today = buenosAiresDay(now);
    const window = await store.readMovementWindow(holderId);
    const fetched: IolMovement[] = [];
    const load = async (from: string, to: string): Promise<number | null> => {
      const range = `start_date=${from}&end_date=${to}`;
      const first = await client.get(
        `/accounts/activities?${range}&country=AR`,
      );
      // Más atrás de lo que IOL entrega: la historia empieza después.
      if (first.status === 400 && to !== today) return null;
      if (first.status !== 200) throw new PartFailure(`http_${first.status}`);
      const activities = unwrap(parseIolActivities(first.body));
      const operations = await client.read(
        `/accounts/activities/operations?${range}&country=AR`,
        parseIolOperations,
      );
      fetched.push(...activities, ...operations);
      return activities.length + operations.length;
    };

    let compareFrom: string;
    let historyFrom: string;
    if (window === null) {
      let to = today;
      compareFrom = today;
      for (let index = 0; index < MOVEMENT_MAX_WINDOWS; index += 1) {
        const from = subtractDays(to, MOVEMENT_WINDOW_DAYS);
        const rows = await load(from, to);
        if (rows === null) break;
        compareFrom = from;
        if (rows === 0) break;
        to = subtractDays(from, 1);
      }
      historyFrom = compareFrom;
    } else {
      historyFrom = window.historyFrom;
      const overlap = subtractDays(
        window.checkedThrough,
        MOVEMENT_OVERLAP_DAYS,
      );
      compareFrom = overlap > historyFrom ? overlap : historyFrom;
      let to = today;
      for (;;) {
        const oldest = subtractDays(to, MOVEMENT_WINDOW_DAYS);
        const from = oldest > compareFrom ? oldest : compareFrom;
        if ((await load(from, to)) === null) throw new PartFailure("http_400");
        if (from === compareFrom) break;
        to = subtractDays(from, 1);
      }
    }

    const plan = planMovementRevisions({
      stored: await store.listMovements(holderId, historyFrom),
      fetched,
      from: compareFrom,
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
      const { status, body } = await client.get(
        `/assets/${symbol}/fixed-income`,
      );
      if (status === 404) {
        sheets.push({ symbol, sheet: null, checkedAt: now });
        continue;
      }
      if (status !== 200) throw new PartFailure(`http_${status}`);
      const parsed = parseIolSheet(body, symbol);
      if (parsed.ok) {
        sheets.push({ symbol, sheet: parsed.value, checkedAt: now });
      } else {
        failure ??= partFailure(parsed);
      }
    }
    // Una ficha ilegible no se lleva a las demás: queda pendiente y, sola, falla.
    if (sheets.length === 0 && failure !== null) throw failure;
    return { part: "sheets", sheets };
  },
};
