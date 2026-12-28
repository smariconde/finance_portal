import { describe, expect, it } from "vitest";

import {
  syntheticBalances,
  syntheticIolBodies,
  syntheticMcpBodies as bodies,
  syntheticPosition,
  syntheticSnapshot,
} from "@/modules/wealth/infrastructure/synthetic-iol-account";

import { parseIolSheet, type IolInstrumentSheet } from "./iol-instrument-sheet";
import {
  movementHash,
  planMovementRevisions,
  type IolMovement,
  type StoredMovement,
} from "./iol-movements";
import {
  adoptStoredMovements,
  IOL_MCP_TOOLS,
  mcpCallBody,
  parseMcpAccessMode,
  parseMcpActivities,
  parseMcpHistory,
  parseMcpPortfolio,
} from "./iol-mcp";
import { partDue, sheetDue, inLocalSession } from "./wealth-freshness";
import {
  assetClassOf,
  DECLARED_ETFS,
  exposureOf,
  issueSymbolOf,
  localSectorOf,
} from "./wealth-instrument";
import {
  buildWealthPortfolio,
  latestMepRate,
  type PortfolioAccount,
} from "./wealth-portfolio";

const value = <T>(parsed: { ok: true; value: T } | { ok: false }): T => {
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  return parsed.value;
};

describe("IOL account through the MCP", () => {
  it("refuses a portfolio without the Argentine balances", () => {
    const usa = new TextDecoder()
      .decode(bodies.portfolio([], "0"))
      .replace(/"arg_ars":\{.*?\}\s*,"arg_usd"/u, '"arg_ars":null,"arg_usd"');
    expect(usa).toContain('"arg_ars":null');
    expect(parseMcpPortfolio(new TextEncoder().encode(usa))).toMatchObject({
      ok: false,
      code: "schema_changed",
    });
  });

  it("keeps what an order does not state as null, and adopts older zeros", () => {
    const body = new TextDecoder()
      .decode(bodies.activities([], [bodies.operation("5", "2026-12-21")]))
      .replace('"quantity":10', '"quantity":null')
      // Así manda IOL lo que la orden no dice.
      .replace('"price":100', '"price":0.00');
    const [row] = value(parseMcpActivities(new TextEncoder().encode(body)));
    expect(row).toMatchObject({ quantity: null, price: null, amount: "1000" });
    const fees = { commission: "1", vat: "0", other: "0" };
    expect(
      adoptStoredMovements(
        [row!],
        [{ ...row!, quantity: "0", price: "0", fees }],
      ),
    ).toMatchObject([{ quantity: null, price: null, fees }]);
  });

  it("reads every amount from its text", () => {
    const read = value(
      parseMcpPortfolio(
        bodies.portfolio(
          [bodies.position(), bodies.position("AL30", "TIT. PUBLICOS", null)],
          "98765432109876543.21",
        ),
      ),
    );
    // Un `number` perdería los centavos.
    expect(read.positionsArs).toBe("98765432109876543.21");
    expect(read.balances.ars.totals.t0).toBe("100.1");
    expect(read.positions[0]).toMatchObject({
      symbol: "SPY",
      currency: "ARS",
      price: "100.1",
      totalCost: "900.05",
      unrealizedPl: "100.95",
      parentSymbol: null,
      maturityDate: null,
    });
    // Sin resultado no hay costo que informar.
    expect(read.positions[1]).toMatchObject({ totalCost: "0" });
    expect(
      value(parseMcpHistory(bodies.history([bodies.day("2026-12-22")]))),
    ).toMatchObject({
      clientId: "900001",
      days: [{ date: "2026-12-22", equityArs: "1000.1", mep: "1500.25" }],
    });
  });

  it("reads the same reply as a stream", () => {
    const json = new TextDecoder().decode(bodies.mode());
    const stream = new TextEncoder().encode(
      `event: message\r\ndata: {"jsonrpc":"2.0","method":"notifications/message"}\r\n\r\nevent: message\ndata: ${json}\n\n`,
    );
    expect(value(parseMcpAccessMode(stream))).toBe("read");
  });

  it("accepts reading or confirming, and refuses automatic or unknown", () => {
    const mode = (current: string, saved: string) =>
      value(
        parseMcpAccessMode(
          bodies.tool(`{"mode":"${current}","saved_mode":"${saved}"}`),
        ),
      );
    expect(mode("read_only", "read_only")).toBe("read");
    expect(mode("manual", "manual")).toBe("confirm");
    // Los dos tienen que decir que se confirma.
    expect(mode("manual", "read_only")).toBe("read");
    expect(mode("read_only", "manual")).toBe("read");
    for (const other of ["automatic", "full", ""]) {
      expect(mode(other, "read_only")).toBe("refused");
      expect(mode("manual", other)).toBe("refused");
    }
    expect(parseMcpAccessMode(bodies.tool("{}")).ok).toBe(false);
  });

  it("names where the shape changed and never quotes a value", () => {
    const changed = parseMcpPortfolio(bodies.portfolio([], `"SECRETO"`));
    expect(changed).toMatchObject({ ok: false, code: "schema_changed" });
    expect(JSON.stringify(changed)).toContain("portfolio_valuation");
    expect(JSON.stringify(changed)).not.toContain("SECRETO");
  });

  it("refuses an error, a repeated day, two clients and another sheet", () => {
    const text = (body: string) => new TextEncoder().encode(body);
    expect(
      parseMcpAccessMode(text(`{"jsonrpc":"2.0","id":1,"error":{"code":-1}}`)),
    ).toMatchObject({ ok: false, code: "error_rpc" });
    expect(
      parseMcpAccessMode(
        text(
          `{"jsonrpc":"2.0","id":1,"result":{"isError":true,"content":[{"type":"text","text":"SECRETO"}]}}`,
        ),
      ),
    ).toMatchObject({ ok: false, code: "error_tool" });
    expect(parseMcpAccessMode(text("<html>"))).toMatchObject({
      ok: false,
      code: "not_json",
    });
    const same = bodies.day("2026-12-22");
    expect(parseMcpHistory(bodies.history([same, same])).ok).toBe(false);
    expect(
      parseMcpHistory(
        bodies.history([same, bodies.day("2026-12-21", { client: 900002 })]),
      ).ok,
    ).toBe(false);
    expect(parseIolSheet(syntheticIolBodies.sheet("OTRO"), "YMCXO").ok).toBe(
      false,
    );
  });

  it("asks only for the four read tools", () => {
    expect(
      IOL_MCP_TOOLS.map(
        (tool) =>
          JSON.parse(new TextDecoder().decode(mcpCallBody(tool))).params,
      ),
    ).toEqual(IOL_MCP_TOOLS.map((name) => ({ name, arguments: {} })));
  });
});

describe("IOL movements", () => {
  const activities = (...rows: string[]) =>
    parseMcpActivities(bodies.activities(rows, []));

  it("reads both kinds, without a commission it does not know", () => {
    const [money, order] = value(
      parseMcpActivities(
        bodies.activities(
          [bodies.movement("7", "2026-12-20")],
          [bodies.operation("7", "2026-12-20")],
        ),
      ),
    );
    expect(money).toMatchObject({
      kind: "activity",
      amount: "-1000.55",
      currency: "ARS",
      settlesOn: "2026-12-20",
      ticketId: "T7",
      symbol: null,
      fees: null,
    });
    expect(order).toMatchObject({
      kind: "operation",
      symbol: "SPY",
      ticketId: null,
    });
  });

  it("keeps the identity and the commission of what the API had stored", () => {
    const fees = { commission: "0.5", vat: "0.05", other: "0" };
    const [a, b] = value(
      activities(
        bodies.movement("7", "2026-12-20"),
        bodies.movement("8", "2026-12-20"),
      ),
    ) as [IolMovement, IolMovement];
    const before = [
      { ...a, externalId: "api-1@2026-12-20", fees },
      { ...b, fees },
    ];
    // `b` ya tiene su ID; `a` toma la única fila igual que quedó libre.
    expect(adoptStoredMovements([a, b], before)).toEqual(before);
    // Otra igual no la toma dos veces.
    const third = { ...a, externalId: "9@2026-12-20" };
    expect(
      adoptStoredMovements([a, b, third], before).map((row) => row.externalId),
    ).toEqual(["api-1@2026-12-20", "8@2026-12-20", "9@2026-12-20"]);
    const other = { ...a, amount: "-5" };
    expect(adoptStoredMovements([other], before)).toEqual([other]);
  });

  it("keeps every content under a repeated ID, in any order", () => {
    const row = bodies.movement("7", "2026-12-20");
    const other = bodies.movement("7", "2026-12-20", "-1");
    const later = bodies.movement("7", "2026-12-21");
    const keys = (...rows: string[]) =>
      value(activities(...rows))
        .map((read) => [read.externalId, read.amount])
        .sort();
    expect(keys(row, row)).toEqual([["7@2026-12-20", "-1000.55"]]);
    expect(keys(row, other, later)).toEqual([
      ["7@2026-12-20", "-1"],
      ["7@2026-12-20:2", "-1000.55"],
      ["7@2026-12-21", "-1000.55"],
    ]);
    expect(keys(later, other, row)).toEqual(keys(row, other, later));
    // Una ventana que ve sólo una de las filas llega a la misma clave.
    expect(keys(later)).toEqual([["7@2026-12-21", "-1000.55"]]);
  });

  it("does not join two copies when the ID says nothing", () => {
    const row = bodies.movement("0", "2026-12-20");
    expect(value(activities(row, row)).map((read) => read.externalId)).toEqual([
      "0@2026-12-20",
      "0@2026-12-20:2",
    ]);
  });

  const stored = (movement: IolMovement): StoredMovement => ({
    movement,
    revision: 1,
    state: "recorded",
    contentHash: movementHash(movement),
  });
  const rows = (count: number, net?: string) =>
    value(
      activities(
        ...Array.from({ length: count }, (_, index) =>
          bodies.movement(String(index), "2026-12-20", net),
        ),
      ),
    );
  const window = { from: "2026-12-01", to: "2026-12-23" };

  it("revises what changed, withdraws what is gone and revives it", () => {
    const before = rows(20);
    const plan = planMovementRevisions({
      stored: before.map(stored),
      fetched: [...rows(1, "-9"), ...before.slice(1, 19)],
      ...window,
    });
    expect(plan).toMatchObject({
      inserted: 0,
      revised: 1,
      withdrawn: 1,
      unchanged: 18,
      massWithdrawal: false,
    });
    const back = planMovementRevisions({
      stored: [{ ...stored(before[0]!), revision: 2, state: "withdrawn" }],
      fetched: [before[0]!],
      ...window,
    });
    expect(back.revisions[0]).toMatchObject({ revision: 3, state: "recorded" });
  });

  it("does not withdraw outside the window and stops on a mass withdrawal", () => {
    const before = rows(20);
    expect(
      planMovementRevisions({
        stored: before.map(stored),
        fetched: [],
        from: "2026-12-21",
        to: "2026-12-23",
      }).revisions,
    ).toEqual([]);
    expect(
      planMovementRevisions({
        stored: before.map(stored),
        fetched: before.slice(0, 17),
        ...window,
      }).massWithdrawal,
    ).toBe(true);
  });
});

describe("what each holding is", () => {
  const at = (
    symbol: string,
    type: string,
    currency = "ARS",
    parentSymbol: string | null = null,
  ) =>
    syntheticPosition({
      symbol,
      type,
      assetClass: type,
      currency,
      parentSymbol,
    });

  it.each([
    [at("AL30", "bonos"), "AL30"],
    [at("AL30D", "bonos", "USD"), "AL30"],
    [at("AL30C", "bonos", "US$"), "AL30"],
    [at("YMCXO", "Obligaciones Negociables"), "YMCXO"],
    [at("YMCXD", "obligaciones_negociables", "USD"), "YMCXO"],
    [at("AAPLD", "cedear", "USD"), "AAPL"],
    [at("AAPLD", "cedear", "USD", "AAPL"), "AAPL"],
    [at("GLD", "cedear"), "GLD"],
    [at("S31X7D", "letras", "USD"), "S31X7D"],
  ])("puts the species under its issue", (position, issue) => {
    expect(issueSymbolOf(position)).toBe(issue);
  });

  it("names the class and leaves the unknown unclassified", () => {
    expect(assetClassOf(at("SPY", "CEDEARS"))).toBe("cedear_etf");
    expect(assetClassOf(at("AAPL", "cedear"))).toBe("cedear");
    expect(assetClassOf(at("GGAL", "Acciones"))).toBe("stock");
    expect(assetClassOf(at("X", "Fondos Comunes de Inversión"))).toBe("fund");
    expect(assetClassOf(at("X", "algo nuevo"))).toBe("unclassified");
  });

  it("declares each ETF once with a ratio", () => {
    expect(new Set(DECLARED_ETFS.map((row) => row.symbol)).size).toBe(
      DECLARED_ETFS.length,
    );
    for (const row of DECLARED_ETFS) {
      expect(Number.isInteger(row.cedearsPerShare)).toBe(true);
      expect(row.cedearsPerShare).toBeGreaterThan(0);
    }
  });

  it("reads the exposure from the sheet and refuses a contradiction", () => {
    const sheet = (
      paymentCurrency: string | null,
      settlementCurrency: string | null,
      bondType: string | null,
    ) => ({ paymentCurrency, settlementCurrency, bondType });
    const bond = "corporate_bond" as const;
    expect(exposureOf("cedear", "ARS", null)).toBe("usd");
    expect(exposureOf(bond, "ARS", sheet("USD", "USD", "hard_dolar"))).toBe(
      "usd",
    );
    expect(exposureOf(bond, "ARS", sheet("ARS", "ARS", "cer"))).toBe("ars_cer");
    expect(exposureOf(bond, "USD", sheet("$", null, "dolar_linked"))).toBe(
      "ars_usd_linked",
    );
    expect(exposureOf(bond, "USD", sheet("USD", "ARS", null))).toBeNull();
    expect(
      exposureOf(bond, "USD", sheet("ARS", null, "hard_dolar")),
    ).toBeNull();
    // Cinco bonos del Tesoro en pesos vienen con ese rótulo.
    expect(exposureOf(bond, "ARS", sheet("ARS", "ARS", "hard_dolar"))).toBe(
      "ars",
    );
    expect(exposureOf(bond, "USD", null)).toBeNull();
    expect(exposureOf("unclassified", "USD", null)).toBeNull();
  });

  it("groups the sheet's sector labels and guesses none", () => {
    expect(localSectorOf("Petróleo y Gas")).toBe("Petróleo y gas");
    expect(localSectorOf("real_estate")).toBe("Inmuebles");
    expect(localSectorOf("otra cosa")).toBeNull();
    expect(localSectorOf(null)).toBeNull();
  });
});

describe("what to ask on open", () => {
  const ran = (
    finishedAt: string,
    status: "succeeded" | "failed" = "succeeded",
  ) => ({ status, finishedAt });
  // Miércoles 23, 12:00 y 19:00 en Buenos Aires.
  const open = "2026-12-23T15:00:00.000Z";
  const closed = "2026-12-23T22:00:00.000Z";

  it("follows the local session", () => {
    expect(inLocalSession(open)).toBe(true);
    expect(inLocalSession(closed)).toBe(false);
    expect(inLocalSession("2026-12-26T15:00:00.000Z")).toBe(false);
    expect(partDue("account", null, open)).toBe(true);
    expect(partDue("account", ran("2026-12-23T14:56:00.000Z"), open)).toBe(
      false,
    );
    expect(partDue("account", ran("2026-12-23T14:55:00.000Z"), open)).toBe(
      true,
    );
    expect(partDue("account", ran("2026-12-23T21:30:00.000Z"), closed)).toBe(
      false,
    );
  });

  it("asks the history once per local day and rests after a failure", () => {
    // 23:30 del 22 en Buenos Aires.
    expect(partDue("history", ran("2026-12-23T02:30:00.000Z"), open)).toBe(
      true,
    );
    expect(partDue("history", ran("2026-12-23T03:30:00.000Z"), open)).toBe(
      false,
    );
    expect(
      partDue("history", ran("2026-12-23T14:56:00.000Z", "failed"), open),
    ).toBe(false);
    expect(
      partDue("history", ran("2026-12-23T14:55:00.000Z", "failed"), open),
    ).toBe(true);
    expect(sheetDue("2026-12-17T15:00:00.000Z", open)).toBe(false);
    expect(sheetDue("2026-12-16T15:00:00.000Z", open)).toBe(true);
  });
});

describe("two accounts as one portfolio", () => {
  const rate = { value: "1000", on: "2026-12-22" };
  const sheet = (symbol: string): IolInstrumentSheet =>
    value(parseIolSheet(syntheticIolBodies.sheet(symbol), symbol));
  const bond = (symbol: string, currency: string, quantity: string) =>
    syntheticPosition({
      symbol,
      type: "obligaciones_negociables",
      assetClass: "obligaciones_negociables",
      currency,
      quantity,
      lotSize: "100",
      price: "100000",
    });
  const account = (
    holderId: string,
    snapshot: PortfolioAccount["snapshot"],
  ): PortfolioAccount => ({ holderId, name: `Titular ${holderId}`, snapshot });

  const a = account(
    "A",
    syntheticSnapshot({
      balances: syntheticBalances("1000", "0"),
      positions: [
        syntheticPosition({ symbol: "SPY", quantity: "10" }),
        bond("YMCXO", "ARS", "5"),
      ],
      reportedPositionsArs: "15000",
      performance: {
        baseValue: "15900",
        profitLoss: "100",
        deposits: { ars: "0", usd: "0" },
        withdrawals: { ars: "0", usd: "0" },
      },
    }),
  );
  const b = account(
    "B",
    syntheticSnapshot({
      balances: syntheticBalances("0", "2.50"),
      positions: [
        syntheticPosition({ symbol: "SPY", quantity: "3" }),
        bond("YMCXD", "USD", "2"),
        syntheticPosition({
          symbol: "RARO",
          type: "algo nuevo",
          assetClass: "",
        }),
      ],
      reportedPositionsArs: "6000.50",
    }),
  );
  const build = (
    accounts: readonly PortfolioAccount[],
    mep: typeof rate | null = rate,
  ) =>
    buildWealthPortfolio({
      accounts,
      sheets: new Map([["YMCXO", sheet("YMCXO")]]),
      rate: mep,
    });

  it("adds both and keeps one row per issue with its holders", () => {
    const read = build([a, b]);
    // 15.000 + 6.000 + 1.000 + 2,50 × 1.000.
    expect(read).toMatchObject({
      totalArs: "24500.00",
      totalUsd: "24.50",
      partial: false,
      cash: { totalArs: "3500.00", percent: "14.3" },
    });
    expect(read.holdings.map((row) => row.symbol)).toEqual([
      "SPY",
      "YMCXO",
      "RARO",
    ]);
    const [spy, on, odd] = read.holdings;
    expect(spy).toMatchObject({ quantity: "13", valueArs: "13000.00" });
    expect(
      on!.parts.map((part) => [part.name, part.quantity, part.species]),
    ).toEqual([
      ["Titular A", "5", ["YMCXO"]],
      ["Titular B", "2", ["YMCXD"]],
    ]);
    expect(on).toMatchObject({ sector: "Petróleo y gas", exposure: "usd" });
    expect(odd).toMatchObject({
      assetClass: "unclassified",
      sourceType: "algo nuevo",
    });
  });

  it("compares each holding with what it cost, and never guesses a cost", () => {
    const row = (symbol: string, quantity: string, totalCost: string) =>
      syntheticPosition({ symbol, quantity, totalCost });
    const book = (id: string, positions: ReturnType<typeof row>[]) =>
      account(
        id,
        syntheticSnapshot({
          positions,
          reportedPositionsArs: String(
            positions.reduce((all, { quantity }) => all + +quantity * 1000, 0),
          ),
        }),
      );
    const read = build([
      book("A", [
        row("SPY", "10", "8000"),
        row("GLD", "3", "4000"),
        row("QQQ", "1", "0"),
      ]),
      book("B", [row("SPY", "2", "2500"), row("DIA", "1", "1000")]),
    ]);
    const of = (symbol: string) =>
      read.holdings.find((holding) => holding.symbol === symbol)!;
    // 12.000 contra 10.500; por titular, 10.000 contra 8.000 y 2.000 contra 2.500.
    expect(of("SPY").result).toEqual({
      amountArs: "1500.00",
      percent: "14.29",
    });
    expect(of("SPY").parts.map((part) => part.result?.percent)).toEqual([
      "25.00",
      "-20.00",
    ]);
    expect(of("GLD").result).toEqual({
      amountArs: "-1000.00",
      percent: "-25.00",
    });
    expect(of("DIA").result).toEqual({ amountArs: "0.00", percent: "0.00" });
    expect(of("QQQ").result).toBeNull();
    // 16.000 contra 15.500, sin la que no tiene costo.
    expect(read.result).toEqual({
      total: { amountArs: "500.00", percent: "3.23" },
      withoutCost: ["QQQ"],
    });
    expect(build([book("A", [])]).result.total).toBeNull();
  });

  it("checks each account against IOL and names the difference", () => {
    const [first, second] = build([a, b]).accounts;
    expect(first).toMatchObject({
      positionsCheck: { status: "matches" },
      equityCheck: { status: "matches", differenceArs: "0.00" },
    });
    expect(second).toMatchObject({
      positionsCheck: { status: "differs", differenceArs: "-0.50" },
      equityCheck: { status: "not_available" },
    });
  });

  it("adds every cut to the whole portfolio", () => {
    const { cuts, totalArs } = build([a, b]);
    for (const slices of Object.values(cuts)) {
      expect(
        slices.reduce((sum, slice) => sum + Number(slice.valueArs), 0),
      ).toBeCloseTo(Number(totalArs), 2);
    }
    expect(cuts.class.map((slice) => slice.key)).toContain("unclassified");
    expect(cuts.sector.map((slice) => slice.key)).toContain("diversified");
  });

  it("says it is partial when an account was never read", () => {
    const read = build([a, account("B", null)]);
    expect(read).toMatchObject({
      partial: true,
      missing: ["Titular B"],
      totalArs: "16000.00",
    });
    expect(build([account("A", null)])).toMatchObject({
      totalArs: null,
      totalUsd: null,
      partial: true,
    });
  });

  it("has no total without a rate when there are dollars", () => {
    expect(build([a, b], null)).toMatchObject({
      totalArs: null,
      totalUsd: null,
      cash: { usd: "2.50", totalArs: null },
      cuts: { class: [] },
    });
    // Sin dólares el total en pesos no necesita el MEP.
    expect(build([a], null)).toMatchObject({
      totalArs: "16000.00",
      totalUsd: null,
    });
  });

  it("falls back to cost plus result when the price does not add up", () => {
    const read = build([
      account(
        "A",
        syntheticSnapshot({
          positions: [
            syntheticPosition({
              symbol: "SPY",
              price: "7",
              totalCost: "900",
              unrealizedPl: "100",
            }),
          ],
          reportedPositionsArs: "1000",
        }),
      ),
    ]);
    expect(read.holdings[0]!.valueArs).toBe("1000.00");
    expect(read.accounts[0]!.positionsCheck.status).toBe("matches");
  });

  it("uses the latest rate of any account and never a zero", () => {
    expect(
      latestMepRate([null, rate, { value: "1010", on: "2026-12-23" }]),
    ).toEqual({ value: "1010", on: "2026-12-23" });
    expect(latestMepRate([{ value: "0", on: "2026-12-23" }])).toBeNull();
    expect(latestMepRate([])).toBeNull();
  });
});
