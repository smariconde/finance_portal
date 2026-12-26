import { describe, expect, it } from "vitest";

import { sessionOf, settlesOnFrom } from "./byma-settlement";
import {
  buildFixedIncomeCatalog,
  competes,
  familyOf,
  followedIssues,
  type QuoteBoard,
  type StoredQuote,
} from "./fixed-income-catalog";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";

const SESSION = "2026-12-23";

const note = (
  symbol: string,
  overrides: Partial<IolInstrumentSheet> = {},
): IolInstrumentSheet => ({
  symbol,
  subtype: "note",
  issuer: "Emisor Sintético SA",
  sector: "energia",
  law: "ny",
  paymentCurrency: "MEP",
  settlementCurrency: "USD",
  bondType: null,
  issueDate: "2025-12-28",
  maturityDate: "2027-12-28",
  rating: null,
  couponType: "fixed",
  couponFrequency: "annual",
  couponRate: "0.08",
  billRate: null,
  dayCount: "30/360",
  payments: [
    { number: 1, on: "2026-12-28", amortization: "0", coupon: "8" },
    { number: 2, on: "2027-12-28", amortization: "100", coupon: "8" },
  ],
  ...overrides,
});
const bill = (symbol: string, billRate = "0.02") =>
  note(symbol, {
    subtype: "bill",
    paymentCurrency: "ARS",
    settlementCurrency: "ARS",
    couponRate: null,
    couponFrequency: null,
    dayCount: null,
    billRate,
    payments: [],
  });

const quote = (
  symbol: string,
  overrides: Partial<StoredQuote> = {},
): StoredQuote => ({
  symbol,
  name: symbol,
  currency: "USD",
  last: "100",
  volume: "1000",
  bid: { price: "99.5", size: "1" },
  ask: { price: "100", size: "1" },
  panel: "notes",
  session: SESSION,
  capturedAt: "2026-12-23T18:00:00.000Z",
  ...overrides,
});

/** Lo operado sale de las mismas cotizaciones. */
const board = (
  quotes: readonly StoredQuote[],
  earlier: QuoteBoard["activity"] = [],
): QuoteBoard => ({
  quotes,
  activity: [
    ...quotes.flatMap(({ symbol, panel, last, volume, session }) =>
      Number(volume) > 0
        ? [
            {
              symbol,
              panel,
              amount: (Number(last) * Number(volume)) / 100,
              lastTradedOn: session,
            },
          ]
        : [],
    ),
    ...earlier,
  ],
});

const build = (
  value: QuoteBoard,
  sheets: readonly IolInstrumentSheet[],
  held: readonly string[] = [],
  missing: readonly string[] = [],
) =>
  buildFixedIncomeCatalog({
    board: value,
    sheets: new Map<string, IolInstrumentSheet | null>([
      ...sheets.map((row) => [row.symbol, row] as const),
      ...missing.map((symbol) => [symbol, null] as const),
    ]),
    held: new Set(held),
  })!;
const familyRows = (catalog: ReturnType<typeof build>, family = "notes_usd") =>
  catalog.families.find((row) => row.family === family)!;

describe("BYMA settlement", () => {
  it.each([
    // El 24 se negocia y no se liquida; el 25 es feriado y sigue el fin de semana.
    ["2026-12-23", "2026-12-28"],
    ["2026-12-24", "2026-12-28"],
    ["2026-12-28", "2026-12-29"],
    ["2026-12-30", "2027-01-04"],
    ["2027-03-24", "2027-03-29"],
  ])("settles a trade of %s on %s", (session, settles) => {
    expect(settlesOnFrom(session)).toBe(settles);
  });

  it.each([
    ["2026-12-23T13:59:00.000Z", "2026-12-22"],
    ["2026-12-23T14:00:00.000Z", "2026-12-23"],
    ["2026-12-24T02:00:00.000Z", "2026-12-23"],
    ["2026-12-26T15:00:00.000Z", "2026-12-24"],
    ["2027-01-01T15:00:00.000Z", "2026-12-30"],
  ])("reads %s as the session of %s", (instant, session) => {
    expect(sessionOf(instant)).toBe(session);
  });
});

describe("fixed income families", () => {
  it("separates what pays dollars, fixed pesos and an index", () => {
    expect(familyOf(note("AAAAO"))).toBe("notes_usd");
    // Paga en pesos al tipo de cambio: no es hard dollar.
    expect(familyOf(note("AAAAO", { paymentCurrency: "AR$" }))).toBeNull();
    expect(
      familyOf(note("AL99", { subtype: "bond", bondType: "hard_dolar" })),
    ).toBe("bonds_usd");
    expect(familyOf(bill("S99E7"))).toBe("fixed_ars");
    expect(familyOf(bill("D99E7", "0"))).toBeNull();
    const pesos = { subtype: "bond", paymentCurrency: "ARS" } as const;
    expect(
      familyOf(
        note("T99E7", {
          ...pesos,
          settlementCurrency: "ARS",
          bondType: "hard_dolar",
        }),
      ),
    ).toBe("fixed_ars");
    for (const bondType of ["cer", "dolar_linked", "tamar", null]) {
      expect(
        familyOf(
          note("TX99", { ...pesos, settlementCurrency: "ARS", bondType }),
        ),
      ).toBeNull();
    }
  });
});

describe("fixed income catalog", () => {
  it("prices a note in its dollar species, net of the fee too", () => {
    const catalog = build(
      board([quote("AAAAD"), quote("AAAAO", { currency: "ARS", last: "1" })]),
      [note("AAAAO")],
    );
    expect(catalog.settlesOn).toBe("2026-12-28");
    const [row] = familyRows(catalog).rows;
    // Liquida el día del cupón: queda un pago de 108 a un año.
    expect(row).toMatchObject({
      symbol: "AAAAO",
      species: "AAAAD",
      price: "100",
      priceBasis: "traded",
      amount: 1000,
      sector: "Energía",
      reading: { tir: "8.0000", tirAfterFee: "7.4520" },
      illiquid: null,
      review: null,
    });
  });

  it("finds a bond's dollar species by its name when the code is shortened", () => {
    const bond = { panel: "bonds", name: "BONO SINTÉTICO 1C" } as const;
    const [row] = familyRows(
      build(
        board([
          quote("BSOC7", { ...bond, currency: "ARS", last: "150000" }),
          quote("BSC7D", bond),
        ]),
        [note("BSOC7", { subtype: "bond", bondType: "hard_dolar" })],
      ),
      "bonds_usd",
    ).rows;
    expect(row).toMatchObject({ species: "BSC7D", price: "100" });
  });

  it("uses the ask when nothing traded and says so", () => {
    const [row] = familyRows(
      build(
        board(
          [quote("AAAAD", { volume: "0", last: "50" })],
          [
            {
              symbol: "AAAAD",
              panel: "notes",
              amount: 10,
              lastTradedOn: "2026-12-10",
            },
          ],
        ),
        [note("AAAAO")],
      ),
    ).rows;
    expect(row).toMatchObject({
      price: "100",
      priceBasis: "ask",
      amount: 0,
      lastTradedOn: "2026-12-10",
      illiquid: "no_recent_trades",
    });
    expect(competes(row!)).toBe(false);
  });

  it("does not let a wide or one-sided book compete", () => {
    const rows = familyRows(
      build(
        board([
          quote("AAAAD", { bid: { price: "97", size: "1" } }),
          quote("BBBBD", { bid: null }),
          quote("CCCCD", { last: "102" }),
        ]),
        [note("AAAAO"), note("BBBBO"), note("CCCCO")],
      ),
    ).rows;
    // La que se puede comprar va primero aunque rinda menos.
    expect(rows.map((row) => [row.symbol, row.illiquid])).toEqual([
      ["CCCCO", null],
      ["AAAAO", "wide_spread"],
      ["BBBBO", "one_sided"],
    ]);
  });

  it("marks a yield far from its peers and a negative one", () => {
    const letters = [..."ABCDEFGHIJ"];
    const prices = [
      100, 100.2, 100.4, 100.6, 100.8, 101, 101.2, 101.4, 80, 120,
    ];
    const { rows, medianYield } = familyRows(
      build(
        board(
          letters.map((letter, index) =>
            quote(`${letter}XX1D`, { last: String(prices[index]) }),
          ),
        ),
        letters.map((letter) => note(`${letter}XX1O`)),
      ),
    );
    expect(rows[0]!.symbol).toBe("AXX1O");
    expect(rows.slice(-2).map((row) => [row.symbol, row.review])).toEqual([
      ["IXX1O", "far_above_peers"],
      ["JXX1O", "negative_yield"],
    ]);
    expect(medianYield).toBeCloseTo(7.25, 1);
  });

  it("marks a long yield far below its peers, never a short one", () => {
    const letters = [..."ABCDEFGHI"];
    const prices = [100, 100.2, 100.4, 100.6, 100.8, 101, 101.2, 101.4];
    const low = (overrides: Parameters<typeof note>[1], price: number) =>
      familyRows(
        build(
          board(
            letters.map((letter, index) =>
              quote(`${letter}XX1D`, { last: String(prices[index] ?? price) }),
            ),
          ),
          letters.map((letter) =>
            note(`${letter}XX1O`, letter === "I" ? overrides : {}),
          ),
        ),
      ).rows.find((row) => row.symbol === "IXX1O")!;
    const long = {
      maturityDate: "2028-12-28",
      payments: [
        { number: 1, on: "2026-12-28", amortization: "0", coupon: "8" },
        { number: 2, on: "2027-12-28", amortization: "0", coupon: "8" },
        { number: 3, on: "2028-12-28", amortization: "100", coupon: "8" },
      ],
    };
    // La misma ficha con el precio de las demás no se marca.
    expect(low(long, 113)).toMatchObject({
      review: "far_below_peers",
    });
    expect(low(long, 100)).toMatchObject({ review: null });
    expect(low({}, 106)).toMatchObject({ review: null });
  });

  it("keeps an issue without flows, with its reason and no yield", () => {
    const [row] = familyRows(
      build(board([quote("AAAAD")]), [note("AAAAO", { payments: [] })]),
    ).rows;
    expect(row).toMatchObject({ reading: null, gap: "no_schedule" });
  });

  it("adds what is held, names what has no sheet and counts the rest", () => {
    const catalog = build(
      board([quote("AAAAD"), quote("BBBBD"), quote("CCCCD")]),
      [note("AAAAO"), note("HELDO")],
      ["HELDO"],
      ["BBBBO"],
    );
    expect(catalog.withoutSheet).toEqual(["BBBBO"]);
    expect(catalog.pending).toBe(1);
    expect(
      familyRows(catalog).rows.map((row) => [row.symbol, row.held, row.gap]),
    ).toEqual([
      ["AAAAO", false, null],
      ["HELDO", true, "no_price"],
    ]);
  });

  it("follows the most traded of each panel", () => {
    const many = board([
      ...Array.from({ length: 90 }, (_, index) =>
        quote(`N${String(index).padStart(2, "0")}XD`, {
          volume: String(index + 1),
        }),
      ),
      quote("S99E7", { panel: "bills", currency: "ARS" }),
      quote("SE99D", { panel: "bills" }),
    ]);
    const issues = followedIssues(many);
    expect(issues).toHaveLength(81);
    expect(issues[0]).toBe("N89XO");
    expect(issues).not.toContain("N09XO");
    expect(issues.at(-1)).toBe("S99E7");
  });

  it("is null before the first panel", () => {
    expect(
      buildFixedIncomeCatalog({
        board: { quotes: [], activity: [] },
        sheets: new Map(),
        held: new Set(),
      }),
    ).toBeNull();
  });
});
