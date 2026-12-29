import { describe, expect, it } from "vitest";

import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { DECLARED_ISSUERS } from "@/modules/wealth/domain/declared-issuers";
import { createInMemoryWealthAccountStore } from "@/modules/wealth/infrastructure/in-memory-wealth-account-store";
import {
  syntheticIolBodies,
  syntheticPanelRow,
  syntheticMcpBodies as bodies,
} from "@/modules/wealth/infrastructure/synthetic-iol-account";
import {
  cafciFund,
  syntheticCafciSheet,
} from "@/modules/wealth/infrastructure/synthetic-cafci-sheet";

import {
  filingId,
  syntheticCnvIndex,
  syntheticCnvStatement,
  syntheticFixPage,
} from "@/modules/wealth/infrastructure/synthetic-issuer-pages";

import { stepWealthSync } from "./wealth-sync-service";

type Answer = { status: number; body?: Uint8Array };
type Call = {
  readonly name: string;
  readonly args: Readonly<Record<string, string>>;
  readonly holder: string;
};

const SHEET = "https://api.iolinversiones.com/broker/assets/YMCXO/fixed-income";
const PANEL = "https://api.iolinversiones.com/broker/market-data/screener?";

const CNV = "https://www.cnv.gov.ar/SitioWeb/Empresas/Empresa/";
const FILING = "https://aif2.cnv.gov.ar/presentations/publicview/";

function setup(
  override: (call: Call) => Answer | Error | null = () => null,
  readsIssuers = false,
) {
  const asked: Call[] = [];
  let clock = Date.parse("2026-12-23T15:00:00.000Z");
  const store = createInMemoryWealthAccountStore(["A", "B"]);
  const answer = ({ name, args }: Call): Answer => {
    switch (name) {
      case "get_access_mode":
        return { status: 200, body: bodies.mode() };
      case "get_portfolio":
        return {
          status: 200,
          body: bodies.portfolio(
            [bodies.position(), bodies.position("YMCXO", "OBL.NEG.")],
            "2002.00",
          ),
        };
      case "get_aum_evolution":
        return {
          status: 200,
          body: bodies.history([bodies.day("2026-12-22")]),
        };
      case "get_activities":
        return {
          status: 200,
          body: bodies.activities(
            [bodies.movement("1", "2026-12-20")],
            [bodies.operation("1", "2026-12-20")],
          ),
        };
      case "funds":
        return {
          status: 200,
          body: syntheticCafciSheet({
            "Mercado de Dinero Peso Argentina": [cafciFund("2565")],
          }),
        };
      case "get_caucion_rate":
        // El reloj arranca el 23 al mediodía: el primer día que liquida es el 28.
        return { status: 200, body: bodies.repo(5, "2026-12-28") };
      case "panel":
        return {
          status: 200,
          body: syntheticIolBodies.panel(
            args["asset_type"] === "obligaciones_negociables"
              ? [
                  syntheticPanelRow("YMCXD", { currency: "USD" }),
                  syntheticPanelRow("YMCXC", { currency: "USD" }),
                  syntheticPanelRow("YMCXO"),
                ]
              : [],
          ),
        };
      case "cnv-index":
        return {
          status: 200,
          body: syntheticCnvIndex(args["cuit"]!, [
            { number: 1, closedOn: "2025-12-31" },
            { number: 2, closedOn: "2026-09-30", period: "TRIMESTRAL" },
          ]),
        };
      case "cnv-filing":
        return {
          status: 200,
          body:
            args["id"] === filingId(1)
              ? syntheticCnvStatement(1, "2025-12-31")
              : syntheticCnvStatement(2, "2026-09-30"),
        };
      case "fix": {
        const issuer = DECLARED_ISSUERS.find(
          ({ fix }) => fix?.id === args["id"],
        );
        return { status: 200, body: syntheticFixPage(issuer!.fix!.name) };
      }
      default:
        return { status: 200, body: syntheticIolBodies.sheet("YMCXO") };
    }
  };
  const egress = (async (request: {
    url: string;
    sourceId: string;
    body?: Uint8Array;
    credentialSubject?: string;
  }) => {
    const holder = request.credentialSubject!;
    let call: Call;
    if (request.sourceId === "cafci-planilla") {
      expect(request).toEqual({
        sourceId: "cafci-planilla",
        url: "https://api.pub.cafci.org.ar/pb_get",
        accept: expect.any(String),
      });
      call = { name: "funds", args: {}, holder: "nobody" };
    } else if (
      request.sourceId === "cnv-emisoras" ||
      request.sourceId === "fix-scr"
    ) {
      // Es público: nunca lleva titular ni credencial.
      expect(Object.keys(request).sort()).toEqual([
        "accept",
        "sourceId",
        "url",
      ]);
      const { url } = request;
      call = url.startsWith(CNV)
        ? { name: "cnv-index", args: { cuit: url.slice(CNV.length) }, holder }
        : url.startsWith(FILING)
          ? {
              name: "cnv-filing",
              args: { id: url.slice(FILING.length) },
              holder,
            }
          : {
              name: "fix",
              args: { id: new URL(url).searchParams.get("id")! },
              holder,
            };
    } else if (request.sourceId === "iol-api") {
      const panel = request.url.startsWith(PANEL);
      if (!panel) expect(request.url).toBe(SHEET);
      call = {
        name: panel ? "panel" : "sheet",
        args: panel
          ? Object.fromEntries(new URL(request.url).searchParams)
          : {},
        holder,
      };
    } else {
      expect(request).toMatchObject({
        sourceId: "iol-mcp",
        url: "https://mcp.invertironline.com/",
        method: "POST",
      });
      const { params } = JSON.parse(new TextDecoder().decode(request.body));
      call = { name: params.name, args: params.arguments, holder };
    }
    asked.push(call);
    const result = override(call) ?? answer(call);
    if (result instanceof Error) throw result;
    return { status: result.status, body: result.body ?? new Uint8Array() };
  }) as unknown as EgressFetch;
  const now = () => new Date((clock += 1_000)).toISOString();
  const step = (
    retryBefore: string | null = null,
    holderIds = ["A", "B"],
    sheetsVia: string | null = "B",
    alsoHeld?: () => Promise<readonly string[]>,
  ) =>
    stepWealthSync(
      { egress, store, now, sleep: async () => {}, alsoHeld },
      {
        holderIds,
        sheetsVia,
        readsFunds: true,
        readsIssuers,
        retryBefore,
      },
    );
  async function drain(
    retryBefore: string | null = null,
    sheetsVia: string | null = "B",
  ) {
    const steps: string[] = [];
    for (let index = 0; index < 60; index += 1) {
      const result = await step(retryBefore, ["A", "B"], sheetsVia);
      if (result.state !== "stepped") return { steps, end: result.state };
      steps.push(
        `${result.holderId}:${result.part}:${result.code ?? result.outcome}`,
      );
    }
    throw new Error("The sync did not settle.");
  }
  return {
    asked,
    store,
    step,
    drain,
    now,
    wait: (minutes: number) => (clock += minutes * 60_000),
  };
}

describe("wealth sync", () => {
  it("reads both accounts first, then the rest, and then nothing", async () => {
    const { drain, asked } = setup();
    expect(await drain()).toEqual({
      steps: [
        "A:account:succeeded",
        "B:account:succeeded",
        // Los precios tampoco: van con la sesión de la API de cualquiera.
        "B:panel:succeeded",
        "A:history:succeeded",
        "B:history:succeeded",
        "A:movements:succeeded",
        "B:movements:succeeded",
        // La ficha no es de nadie: la segunda cuenta ya la encuentra.
        "A:sheets:succeeded",
        "A:funds:succeeded",
        "A:repos:succeeded",
      ],
      end: "fresh",
    });
    const before = asked.length;
    expect((await drain()).steps).toEqual([]);
    expect(asked).toHaveLength(before);
  });

  it("keeps each request with its holder's credential", async () => {
    const { step, asked } = setup();
    await step(null, ["B"]);
    expect(asked.map((row) => [row.name, row.holder])).toEqual([
      ["get_access_mode", "B"],
      ["get_portfolio", "B"],
    ]);
  });

  it("reads nothing of an account whose access is automatic", async () => {
    const { drain, asked, store } = setup(({ name, holder }) =>
      name === "get_access_mode" && holder === "A"
        ? { status: 200, body: bodies.mode("automatic") }
        : null,
    );
    const { steps } = await drain();
    expect(steps).toContain("A:account:access_mode_refused");
    expect(steps).toContain("B:account:succeeded");
    expect(
      asked.filter(
        ({ name, holder }) => holder === "A" && name !== "get_access_mode",
      ),
    ).toEqual([]);
    expect((await store.readState("A")).snapshot).toBeNull();
  });

  it("reads the three panels and follows what trades, without an account", async () => {
    const { step, asked, store } = setup();
    const only = () => step(null, [], "B");
    expect(await only()).toMatchObject({ part: "panel", outcome: "succeeded" });
    expect(asked.map(({ args }) => args["asset_type"])).toEqual([
      "obligaciones_negociables",
      "bonos",
      "letras",
    ]);
    const board = await store.readQuoteBoard("2026-12-01");
    // La especie cable no se guarda.
    expect(board.quotes.map(({ symbol }) => symbol)).toEqual([
      "YMCXD",
      "YMCXO",
    ]);
    expect(await only()).toMatchObject({ part: "sheets" });
    expect(await store.listSheets(["YMCXO"])).toHaveLength(1);
    expect(await only()).toEqual({ state: "fresh" });
  });

  it("keeps what it had when a panel comes back empty", async () => {
    const { step } = setup(({ name }) =>
      name === "panel"
        ? { status: 200, body: syntheticIolBodies.panel([]) }
        : null,
    );
    expect(await step(null, [], "B")).toMatchObject({
      part: "panel",
      outcome: "failed",
      code: "empty_panel",
    });
  });

  it("asks for sheets only with someone's API session", async () => {
    const { drain, asked } = setup();
    expect((await drain(null, null)).steps.join()).not.toContain("sheets");
    expect((await drain()).steps).toEqual([
      "B:panel:succeeded",
      "A:sheets:succeeded",
    ]);
    // La ficha de A se pide con la sesión de B: no es de nadie.
    expect(asked.at(-1)).toMatchObject({ name: "sheet", holder: "B" });
  });

  it("follows the issues another portfolio holds, once each", async () => {
    // Ningún panel trae la emisión: sólo se sigue porque los ahorros la tienen.
    const run = setup(({ name }) =>
      name === "panel"
        ? { status: 200, body: syntheticIolBodies.panel([]) }
        : null,
    );
    const steps: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const result = await run.step(null, [], "B", async () => ["YMCXO"]);
      if (result.state !== "stepped") break;
      steps.push(`${result.part}:${result.outcome}`);
    }
    expect(steps).toEqual(["panel:failed", "sheets:succeeded"]);
    expect(await run.store.listSheets(["YMCXO"])).toHaveLength(1);
    expect(run.asked.filter(({ name }) => name === "sheet")).toHaveLength(1);
  });

  it("compares ten years of movements in one call every time", async () => {
    const { drain, store, asked, wait } = setup();
    await drain();
    wait(61);
    await drain();
    expect(await store.readMovementWindow("A")).toEqual({
      historyFrom: "2016-12-23",
      checkedThrough: "2026-12-23",
    });
    expect(await store.listMovements("A", "2000-01-01")).toHaveLength(2);
    expect(
      asked
        .filter((row) => row.holder === "A" && row.name === "get_activities")
        .map((row) => row.args),
    ).toEqual([
      { start_date: "2016-12-23", end_date: "2026-12-23" },
      { start_date: "2016-12-23", end_date: "2026-12-23" },
    ]);
  });

  it("widens a shorter stored window and keeps a longer one", async () => {
    for (const [stored, asked] of [
      ["2024-12-24", "2016-12-23"],
      ["2015-01-01", "2015-01-01"],
    ] as const) {
      const sync = setup();
      const until = "2026-12-23T15:02:00.000Z";
      await sync.store.claim("A", "2026-12-23T15:00:00.000Z", until);
      await sync.store.complete(
        "A",
        until,
        {
          runId: "00000000-0000-4000-8000-000000000001",
          part: "movements",
          startedAt: "2026-12-20T15:00:00.000Z",
          finishedAt: "2026-12-20T15:00:01.000Z",
          requests: 1,
          status: "succeeded",
          code: null,
          parserVersion: "synthetic",
        },
        {
          part: "movements",
          revisions: [],
          historyFrom: stored,
          checkedThrough: "2026-12-20",
        },
      );
      await sync.drain();
      expect(
        sync.asked.find(
          (row) => row.holder === "A" && row.name === "get_activities",
        )?.args.start_date,
      ).toBe(asked);
      expect((await sync.store.readMovementWindow("A"))?.historyFrom).toBe(
        asked,
      );
    }
  });

  it("asks the daily history up to yesterday, the last closed day", async () => {
    const { drain, asked } = setup();
    await drain();
    expect(
      asked
        .filter((row) => row.holder === "A" && row.name === "get_aum_evolution")
        .map((row) => row.args),
    ).toEqual([
      { from_date: "2025-12-24", to_date: "2026-12-22", country: "ARG" },
    ]);
  });

  it("isolates a failure, waits, and retries once when asked", async () => {
    let down = true;
    const { drain, store, now } = setup(({ name, holder }) =>
      down && holder === "A" && name === "get_portfolio"
        ? { status: 500 }
        : null,
    );
    const first = await drain();
    expect(first.steps[0]).toBe("A:account:http_500");
    expect(first.steps).toContain("B:account:succeeded");
    expect((await store.readState("A")).snapshot).toBeNull();
    expect((await drain()).steps).toEqual([]);
    // Pedirlo de nuevo no repite la misma falla sin fin.
    expect((await drain(now())).steps).toEqual(["A:account:http_500"]);
    down = false;
    expect((await drain(now())).steps[0]).toBe("A:account:succeeded");
  });

  it("logs the key path of a changed shape and the code of the door", async () => {
    const changed = setup(({ name }) =>
      name === "get_portfolio"
        ? { status: 200, body: bodies.tool(`{"country":"un texto"}`) }
        : null,
    );
    expect((await changed.drain()).steps[0]).toMatch(
      /^A:account:schema_changed:data\.currency/u,
    );
    const blocked = setup(() =>
      Object.assign(new Error("secret detail"), { code: "source_disabled" }),
    );
    expect((await blocked.drain()).steps[0]).toBe("A:account:source_disabled");
  });

  it("stores an account whose movements share an ID and then finds no news", async () => {
    const rows = [
      bodies.movement("7", "2026-12-20"),
      bodies.movement("7", "2026-12-20", "-1"),
      bodies.movement("7", "2026-06-01"),
    ];
    const { drain, store, wait } = setup(({ name }) =>
      name === "get_activities"
        ? { status: 200, body: bodies.activities(rows, []) }
        : null,
    );
    expect((await drain()).steps).toContain("A:movements:succeeded");
    const first = (await store.listMovements("A", "2000-01-01")).filter(
      (row) => row.movement.kind === "activity",
    );
    expect(first).toHaveLength(3);
    wait(61);
    await drain();
    expect(
      (await store.listMovements("A", "2000-01-01")).filter(
        (row) => row.movement.kind === "activity",
      ),
    ).toEqual(first);
  });

  it("does not write when many movements vanish", async () => {
    const many = Array.from({ length: 20 }, (_, index) =>
      bodies.movement(String(index), "2026-12-20"),
    );
    let rows = many;
    const { drain, store, wait } = setup(({ name }) =>
      name === "get_activities"
        ? { status: 200, body: bodies.activities(rows, []) }
        : null,
    );
    await drain();
    rows = many.slice(0, 5);
    wait(61);
    expect((await drain()).steps).toContain("A:movements:mass_change_guard");
    expect(
      (await store.listMovements("A", "2000-01-01")).every(
        (row) => row.state === "recorded",
      ),
    ).toBe(true);
  });

  it("notes a missing sheet and keeps the good ones beside a bad one", async () => {
    const missing = setup(({ name }) =>
      name === "sheet" ? { status: 404 } : null,
    );
    await missing.drain();
    expect(await missing.store.listSheets(["YMCXO"])).toMatchObject([
      { sheet: null },
    ]);
    const bad = setup(({ name }) =>
      name === "sheet"
        ? { status: 200, body: syntheticIolBodies.encode(`{"symbol":"OTRO"}`) }
        : null,
    );
    expect((await bad.drain()).steps.join()).toMatch(/sheets:schema_changed/u);
  });

  it("asks funds once a day and the repo rate for a day that settles", async () => {
    const { drain, asked, store, wait } = setup();
    await drain();
    const market = () =>
      asked
        .filter(({ name }) => /funds|caucion/u.test(name))
        .map(({ name, holder }) => `${holder}:${name}`);
    const first = ["nobody:funds", "A:get_caucion_rate", "A:get_caucion_rate"];
    expect(market()).toEqual(first);
    expect(
      asked
        .filter(({ name }) => name === "get_caucion_rate")
        .map((c) => c.args),
    ).toEqual([
      { days: 5, currency: "ARS", caucion_type: "colocadora" },
      { days: 5, currency: "USD", caucion_type: "colocadora" },
    ]);
    expect(await store.listFundQuotes("2026-12-01")).toMatchObject([
      { code: "2565", on: "2026-12-24", monthChange: "1.346" },
    ]);
    expect(await store.listRepoRates("2026-12-01")).toMatchObject([
      { currency: "ARS", days: 5, dueOn: "2026-12-28", rate: "22.5" },
      { currency: "USD", rate: "22.5" },
    ]);
    // Media hora después, con la rueda abierta, sólo la tasa.
    wait(31);
    await drain();
    expect(market().slice(3)).toEqual(first.slice(1));
    // Cerrada la rueda, no hay tasa que pedir.
    wait(5 * 60);
    await drain();
    expect(market()).toHaveLength(5);
  });

  it("names a repo answer for another term or in another unit", async () => {
    for (const [body, code] of [
      [bodies.repo(1, "2026-12-24"), "repo_term_mismatch"],
      [bodies.repo(5, "2026-12-28", "0.22"), "repo_rate_out_of_range"],
      [bodies.tool(`{"otra":1}`), "schema_changed"],
    ] as const) {
      const { drain } = setup(({ name }) =>
        name === "get_caucion_rate" ? { status: 200, body } : null,
      );
      expect((await drain()).steps.at(-1)).toContain(`A:repos:${code}`);
    }
  });

  describe("issuers", () => {
    const FIRST = DECLARED_ISSUERS[0]!;
    const issuerSteps = (steps: readonly string[]) =>
      steps.filter((step) => step.startsWith("A:issuers"));
    const pages = (asked: readonly Call[]) =>
      asked.filter(({ name }) =>
        ["cnv-index", "cnv-filing", "fix"].includes(name),
      );

    it("reads each one once, then only its index and rating a week later", async () => {
      const { asked, drain, store, wait } = setup(() => null, true);
      expect(issuerSteps((await drain()).steps)).toHaveLength(25);
      const first = pages(asked);
      const rated = DECLARED_ISSUERS.filter(({ fix }) => fix !== null).length;
      expect(first).toHaveLength(25 * 3 + rated);
      expect((await store.listIssuers())[0]).toMatchObject({
        check: { code: null, misdated: 0 },
        statements: [{ number: 1 }, { number: 2 }],
        ratings: [{ rating: "AA-(arg)" }],
      });

      wait(6 * 24 * 60);
      expect(issuerSteps((await drain()).steps)).toEqual([]);
      wait(25 * 60);
      expect(issuerSteps((await drain()).steps)).toHaveLength(25);
      expect(pages(asked).slice(first.length)).toHaveLength(25 + rated);
    });

    it("keeps what it could read, goes on with the others and retries when asked", async () => {
      let broken = true;
      const { asked, drain, now, store } = setup(
        ({ name, args }) =>
          broken && name === "cnv-filing" && args["id"] === filingId(2)
            ? { status: 503 }
            : null,
        true,
      );
      const { steps, end } = await drain();
      expect(issuerSteps(steps)).toHaveLength(25);
      expect(end).toBe("fresh");
      const stored = (await store.listIssuers()).find(
        ({ check }) => check.cuit === FIRST.cuit,
      );
      expect(stored).toMatchObject({
        check: { code: "http_503" },
        statements: [{ number: 1 }],
        ratings: [{ rating: "AA-(arg)" }],
      });

      broken = false;
      const before = pages(asked).length;
      await drain(now());
      // Sólo el balance que faltaba, con el índice y la calificación.
      expect(
        pages(asked)
          .slice(before)
          .filter(({ name }) => name === "cnv-filing"),
      ).toHaveLength(25);
      expect(
        (await store.listIssuers()).every(({ check }) => check.code === null),
      ).toBe(true);
    });

    it("stops the part when the source is out of quota", async () => {
      const { asked, drain } = setup(
        ({ name }) =>
          name === "cnv-index"
            ? Object.assign(new Error("quota"), {
                code: "daily_budget_exhausted",
              })
            : null,
        true,
      );
      const { steps } = await drain();
      expect(issuerSteps(steps)).toEqual([expect.stringContaining("budget")]);
      expect(pages(asked)).toHaveLength(1);
    });
  });
});
