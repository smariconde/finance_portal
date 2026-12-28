import { describe, expect, it } from "vitest";

import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import { scenarioBook } from "./scenario-book";
import type { AssetClass } from "./wealth-instrument";
import type { Holding, WealthPortfolio } from "./wealth-portfolio";
import {
  inBounds,
  runScenario,
  SCENARIO_KEYS,
  scenarioPresets,
  type Shocks,
} from "./wealth-scenarios";

const SETTLES = "2026-12-28";
const CALM: Shocks = {
  usRates: 0,
  countryRisk: 0,
  noteSpread: 0,
  oilSpread: 0,
  dollarRise: 0,
  inflationPass: 50,
  worldEquity: 0,
  localEquity: 0,
  recovery: 35,
  defaulted: null,
};

const holding = (
  symbol: string,
  assetClass: AssetClass,
  valueUsd: string,
  extra: Partial<Holding> = {},
): Holding => ({
  symbol,
  name: symbol,
  assetClass,
  sourceType: assetClass,
  exposure: "usd",
  sector: null,
  issuer: null,
  maturityDate: null,
  quantity: "1000",
  valueArs: String(Number(valueUsd) * 1000),
  valueUsd,
  weightPercent: null,
  result: null,
  parts: [],
  ...extra,
});

/** Liquida el día de un cupón: queda un pago de 108 a un año. */
const sheet = (
  symbol: string,
  extra: Partial<IolInstrumentSheet> = {},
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
  ...extra,
});
const sovereign = (symbol: string) =>
  sheet(symbol, {
    subtype: "bond",
    bondType: "hard_dolar",
    issuer: "República Argentina",
  });

function portfolio(
  holdings: readonly Holding[],
  cash = { ars: "0", usd: "0" },
  extra: Partial<WealthPortfolio> = {},
): WealthPortfolio {
  const total =
    holdings.reduce((sum, row) => sum + Number(row.valueUsd), 0) +
    Number(cash.ars) / 1000 +
    Number(cash.usd);
  return {
    rate: { value: "1000", on: "2026-12-23" },
    partial: false,
    missing: [],
    totalArs: String(total * 1000),
    totalUsd: String(total),
    cash: { ...cash, totalArs: null, totalUsd: null, percent: null },
    accounts: [],
    holdings,
    result: { total: null, withoutCost: [] },
    cuts: { class: [], currency: [], sector: [], issuer: [] },
    ...extra,
  };
}

const book = (
  holdings: readonly Holding[],
  sheets: readonly IolInstrumentSheet[] = [],
  cash?: { ars: string; usd: string },
) =>
  scenarioBook({
    portfolio: portfolio(holdings, cash),
    sheets: new Map(sheets.map((row) => [row.symbol, row])),
    settlesOn: SETTLES,
  })!;
const after = (
  value: ReturnType<typeof book>,
  shocks: Partial<Shocks>,
  symbol: string,
) =>
  runScenario(value, { ...CALM, ...shocks }).lines.find(
    (line) => line.symbol === symbol,
  )?.afterUsd;

const NOTE = holding("AAAAO", "corporate_bond", "1000", {
  issuer: "Emisor Sintético SA",
});
const BOND = holding("AL99", "government_bond", "1000", {
  issuer: "República Argentina",
});

describe("wealth scenarios", () => {
  const mixed = book(
    [
      NOTE,
      BOND,
      holding("ACME", "cedear", "333.33"),
      holding("LOCA", "stock", "77.77", { exposure: "ars" }),
      holding("TX99", "government_bond", "123.45", { exposure: "ars_cer" }),
    ],
    [sheet("AAAAO"), sovereign("AL99")],
    { ars: "50000", usd: "12.34" },
  );

  it("returns exactly the stored value when nothing changes", () => {
    const result = runScenario(mixed, { ...CALM, inflationPass: 90 });
    expect(result.afterUsd).toBe(result.beforeUsd);
    expect(result).toMatchObject({ changeUsd: 0, changePercent: 0, lines: [] });
  });

  it("discounts every payment of a dollar bond again", () => {
    // 108 a un año, a 8 %: con un punto más, 108 ÷ 1,09.
    expect(after(mixed, { usRates: 1 }, "AAAAO")).toBeCloseTo(1080 / 1.09, 3);
    const long = book(
      [NOTE],
      [
        sheet("AAAAO", {
          maturityDate: "2036-12-28",
          payments: Array.from({ length: 11 }, (_, year) => ({
            number: year + 1,
            on: `${2026 + year}-12-28`,
            amortization: year === 10 ? "100" : "0",
            coupon: "8",
          })),
        }),
      ],
    );
    // Calculado aparte con los días corridos sobre 365; la duration sola daría 664.
    const days = Array.from(
      { length: 10 },
      (_, year) =>
        (Date.UTC(2027 + year, 11, 28) - Date.UTC(2026, 11, 28)) / 86_400_000,
    );
    const pv = (rate: number) =>
      days.reduce(
        (sum, day, index) =>
          sum + (index === 9 ? 108 : 8) / (1 + rate) ** (day / 365),
        0,
      );
    const line = runScenario(long, { ...CALM, usRates: 5 }).lines[0]!;
    expect(line.afterUsd).toBeCloseTo(
      (1000 * pv(line.yields!.to / 100)) / 100,
      1,
    );
    expect(line.afterUsd).toBeGreaterThan(700);
  });

  it("adds the rate and each spread once, to whom it belongs", () => {
    const shocks = { usRates: 1, countryRisk: 5, noteSpread: 2, oilSpread: 3 };
    expect(after(mixed, shocks, "AL99")).toBeCloseTo(1080 / 1.14, 3);
    expect(after(mixed, shocks, "AAAAO")).toBeCloseTo(1080 / 1.11, 3);
    expect(after(mixed, { countryRisk: 5 }, "AAAAO")).toBeUndefined();
    expect(after(mixed, { noteSpread: 5 }, "AL99")).toBeUndefined();
  });

  it("moves oil only for its issuers, by sector or by declaration", () => {
    const oil = book(
      [
        NOTE,
        holding("BBBBO", "corporate_bond", "1000", {
          issuer: "Otro Emisor SA",
          sector: "Petróleo y gas",
        }),
        // IOL rotula «Energía» a una petrolera.
        holding("CCCCO", "corporate_bond", "1000", {
          issuer: "Tecpetrol S.A.",
          sector: "Energía",
        }),
      ],
      [sheet("AAAAO"), sheet("BBBBO"), sheet("CCCCO")],
    );
    expect(
      runScenario(oil, { ...CALM, oilSpread: 3 }).lines.map(
        (row) => row.symbol,
      ),
    ).toEqual(["BBBBO", "CCCCO"]);
  });

  it("takes the devaluation from pesos and gives CER back what passes", () => {
    const shocks = { dollarRise: 25, inflationPass: 60 };
    expect(after(mixed, shocks, "Pesos")).toBeCloseTo(40, 10);
    expect(after(mixed, shocks, "TX99")).toBeCloseTo(
      (123.45 * 1.15) / 1.25,
      10,
    );
    expect(after(mixed, { ...shocks, inflationPass: 100 }, "TX99")).toBe(
      undefined,
    );
    // Lo que está en dólares y las acciones no se tocan.
    expect(
      runScenario(mixed, { ...CALM, ...shocks }).lines.map((row) => row.symbol),
    ).toEqual(["Pesos", "TX99"]);
  });

  it("moves equities only by what is declared", () => {
    const shocks = { worldEquity: -30, localEquity: -50 };
    expect(after(mixed, shocks, "ACME")).toBeCloseTo(233.331, 6);
    expect(after(mixed, shocks, "LOCA")).toBeCloseTo(38.885, 6);
  });

  it("pays the recovery on what the issuer owes, not on the price", () => {
    // Nominal de 1.000 a mitad de precio: el recupero sigue siendo sobre 1.000.
    const cheap = book(
      [{ ...NOTE, valueUsd: "500" }, BOND],
      [sheet("AAAAO"), sovereign("AL99")],
    );
    const result = runScenario(cheap, {
      ...CALM,
      usRates: 1,
      defaulted: "Emisor Sintético SA",
    });
    const line = result.lines.find((row) => row.symbol === "AAAAO")!;
    expect(line).toMatchObject({ defaulted: "on_claim", yields: null });
    expect(line.afterUsd).toBeCloseTo(350, 6);
    // El resto sigue su escenario.
    expect(result.lines.map((row) => row.symbol)).toContain("AL99");

    const unknown = book([NOTE], []);
    expect(
      runScenario(unknown, { ...CALM, defaulted: "Emisor Sintético SA" })
        .lines[0],
    ).toMatchObject({ defaulted: "on_price", afterUsd: 350 });
  });

  it("keeps the value of what it cannot read, by name", () => {
    const blind = book([
      NOTE,
      holding("???", "unclassified", "10", { exposure: null }),
    ]);
    expect(blind.assets.map((row) => row.reaction)).toEqual([
      { kind: "still", reason: "no_yield" },
      { kind: "still", reason: "unclassified" },
    ]);
    expect(
      runScenario(blind, { ...CALM, usRates: 5, dollarRise: 50 }).lines,
    ).toEqual([]);
  });

  it("does not reprice from a yield nobody would believe", () => {
    // Un pago de 108 a un año a precio 120 rinde −10 %.
    const odd = book([{ ...NOTE, valueUsd: "1200" }], [sheet("AAAAO")]);
    expect(odd.assets[0]!.reaction).toEqual({
      kind: "still",
      reason: "no_yield",
    });
  });

  it("moves a fund only by its currency", () => {
    const fund = book([holding("FCI", "fund", "100", { exposure: "ars" })]);
    expect(fund.assets[0]).toMatchObject({
      currencyOnly: true,
      reaction: { kind: "pesos" },
    });
  });

  it("defaults the largest private debtor first", () => {
    const presets = scenarioPresets(
      book(
        [{ ...BOND, valueUsd: "5000" }, NOTE],
        [sheet("AAAAO"), sovereign("AL99")],
      ),
    );
    expect(presets.default.defaulted).toBe("Emisor Sintético SA");
    expect(scenarioPresets(book([BOND])).default.defaulted).toBe(
      "República Argentina",
    );
    expect(
      scenarioPresets(book([holding("ACME", "cedear", "1")])).default.defaulted,
    ).toBeNull();
    for (const key of SCENARIO_KEYS) {
      for (const [field, value] of Object.entries(presets[key])) {
        if (field === "defaulted") continue;
        expect(inBounds(field as "usRates", value as number)).toBe(true);
      }
    }
    expect(inBounds("recovery", Number.NaN)).toBe(false);
  });

  it("has no book without an exchange rate or a total", () => {
    const read = (value: WealthPortfolio) =>
      scenarioBook({ portfolio: value, sheets: new Map(), settlesOn: SETTLES });
    expect(read(portfolio([NOTE], undefined, { rate: null }))).toBeNull();
    expect(read(portfolio([NOTE], undefined, { totalUsd: null }))).toBeNull();
    expect(read(portfolio([]))).toBeNull();
  });
});
