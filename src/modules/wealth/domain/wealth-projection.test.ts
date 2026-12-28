import { describe, expect, it } from "vitest";

import { syntheticProjection } from "@/modules/wealth/application/wealth-projection-store.contract";
import { syntheticPolicy } from "@/modules/wealth/application/wealth-policy-store.contract";

import {
  annualizedLevels,
  dollarFundRange,
  expectedEquity,
  heldBondYield,
  medianNoteYield,
} from "./projection-references";
import type { WealthPortfolio } from "./wealth-portfolio";
import {
  parseProjection,
  PROJECTION_CASES,
  projectionMix,
  projectWealth,
  type ProjectionMix,
  type WealthProjection,
} from "./wealth-projection";

const mix: ProjectionMix = {
  equity: 0.5,
  bonds: 0.4,
  liquidity: 0.1,
  basis: "plan",
};
const project = (
  overrides: Partial<WealthProjection> = {},
  startUsd = 10_000,
) => projectWealth({ startUsd, mix, plan: syntheticProjection(overrides) });
const free = {
  purchaseCostPercent: "0",
  yearlyCostPercent: "0",
  inflationPercent: "0",
};
const flat = (rate: string) => ({
  equity: rate,
  bonds: rate,
  liquidity: rate,
});
const portfolio = (cuts: Record<string, string>) =>
  ({
    cuts: {
      class: Object.entries(cuts).map(([key, valueArs]) => ({ key, valueArs })),
    },
  }) as unknown as WealthPortfolio;

describe("projectWealth", () => {
  // Calculado aparte con `Decimal` de Python, con la fórmula cerrada de la renta.
  it("matches an independent calculation", () => {
    const { cases, goals } = project();
    const expected = {
      low: [22877.9204, 19246.6867, 3557.2083, 10.9543, 5525.9792],
      mid: [28159.4074, 22175.4603, 5177.7009, 78.9027, 696.3072],
      high: [34718.8433, 25584.5072, 7005.7561, 175.9354, 253.3909],
    };
    for (const key of PROJECTION_CASES) {
      const { value, spending, monthlyIncome } = cases[key];
      const required = goals[0]![key].requiredMonthly!;
      [value, spending.value, spending.spent, monthlyIncome, required].forEach(
        (number, index) => expect(number).toBeCloseTo(expected[key][index]!, 3),
      );
      expect(goals[0]![key].missingMonthly).toBeCloseTo(required - 100, 6);
    }
  });

  it("splits the total between what was there, contributions and returns", () => {
    const { cases, contributions, startUsd, years } = project();
    expect(contributions).toBe(12_000);
    for (const key of PROJECTION_CASES) {
      expect(startUsd + contributions + cases[key].earned).toBeCloseTo(
        cases[key].value,
        6,
      );
      expect(cases[key].costs).toBeGreaterThan(0);
      expect(years.at(-1)![key]).toBe(cases[key].value);
    }
    expect(years).toHaveLength(11);
    expect(years[0]).toEqual({
      year: 0,
      contributed: 10_000,
      low: 10_000,
      mid: 10_000,
      high: 10_000,
    });
  });

  it("compounds a plain rate to the exact yearly figure", () => {
    const { cases } = project({
      ...free,
      monthlyUsd: "0",
      years: "2",
      cases: { low: flat("0"), mid: flat("10"), high: flat("20") },
      dividendPercent: "0",
    });
    expect(cases.low.value).toBeCloseTo(10_000, 6);
    expect(cases.mid.value).toBeCloseTo(12_100, 6);
    expect(cases.high.value).toBeCloseTo(14_400, 6);
    expect(cases.mid.costs).toBe(0);
  });

  it("shrinks what only keeps up in dollars, and says no contribution buys income", () => {
    const { cases, goals } = project({
      ...free,
      inflationPercent: "5",
      cases: { low: flat("1"), mid: flat("5"), high: flat("8") },
      goals: [
        { kind: "monthly_income", amountUsd: "100", years: "10" },
        { kind: "capital", amountUsd: "50000", years: "10" },
      ],
    });
    expect(cases.low.earned).toBeLessThan(0);
    expect(cases.low.monthlyIncome).toBe(0);
    expect(goals[0]!.low).toEqual({
      reaches: 0,
      requiredMonthly: null,
      missingMonthly: null,
    });
    expect(goals[1]!.low.requiredMonthly).toBeGreaterThan(0);
  });

  it("asks for nothing extra once the goal is covered", () => {
    const goal = { kind: "capital", amountUsd: "9000", years: "5" } as const;
    const { goals } = project({ goals: [goal] });
    expect(goals[0]!.mid.requiredMonthly).toBe(0);
    expect(goals[0]!.mid.missingMonthly).toBe(0);
  });

  it("reaches the goal exactly with the contribution it asks for", () => {
    const goal = { kind: "capital", amountUsd: "80000", years: "10" } as const;
    const required = project({ goals: [goal] }).goals[0]!.mid.requiredMonthly!;
    const again = project({ goals: [goal], monthlyUsd: String(required) });
    expect(again.goals[0]!.mid.reaches).toBeCloseTo(80_000, 5);
  });

  it("starts from nothing", () => {
    const { cases } = project({ monthlyUsd: "0" }, 0);
    expect(cases.high).toMatchObject({ value: 0, earned: 0, monthlyIncome: 0 });
  });
});

describe("parseProjection", () => {
  it("reads a comma and drops zeros", () => {
    const parsed = parseProjection(
      syntheticProjection({
        monthlyUsd: "0150,50",
        dividendPercent: "1,0",
        cases: {
          low: { equity: "−2,5", bonds: "-0", liquidity: "0" },
          mid: flat("1"),
          high: flat("2"),
        },
      }),
    );
    expect(parsed).toMatchObject({
      ok: true,
      plan: {
        monthlyUsd: "150.5",
        dividendPercent: "1",
        cases: { low: { equity: "-2.5", bonds: "0" } },
      },
    });
  });

  it("names every field it does not understand", () => {
    expect(
      parseProjection(
        syntheticProjection({
          monthlyUsd: "1.000.000",
          years: "0",
          inflationPercent: "",
        }),
      ),
    ).toEqual({
      ok: false,
      problems: [
        { field: "monthlyUsd", code: "not_an_amount" },
        { field: "years", code: "not_years" },
        { field: "inflationPercent", code: "not_a_percent" },
      ],
    });
  });

  it("needs a range, in order", () => {
    const cases = { low: flat("3"), mid: flat("3"), high: flat("3") };
    expect(parseProjection(syntheticProjection({ cases }))).toMatchObject({
      problems: [{ code: "not_a_range" }],
    });
    expect(
      parseProjection(
        syntheticProjection({
          cases: { ...cases, mid: { ...flat("3"), bonds: "9" } },
        }),
      ),
    ).toMatchObject({
      problems: [{ field: "cases.high.bonds", code: "not_ordered" }, {}],
    });
  });
});

describe("projectionMix", () => {
  it("prefers the plan over what is held", () => {
    const held = portfolio({ cedear: "900", cash: "100" });
    expect(projectionMix(held, syntheticPolicy())).toEqual(mix);
    expect(projectionMix(held, null)).toEqual({
      equity: 0.9,
      bonds: 0,
      liquidity: 0.1,
      basis: "holdings",
    });
  });

  it("leaves out what has no class, and gives up with nothing left", () => {
    expect(
      projectionMix(portfolio({ bill: "50", unclassified: "50" }), null),
    ).toMatchObject({ bonds: 1 });
    expect(projectionMix(portfolio({ unclassified: "50" }), null)).toBeNull();
  });
});

describe("projection references", () => {
  it("annualizes only a year or more", () => {
    const levels = (to: string, value: string) => [
      { on: "2024-01-01", value: "100" },
      { on: to, value },
    ];
    expect(annualizedLevels([])).toBeNull();
    expect(annualizedLevels(levels("2024-06-01", "110"))).toBeNull();
    expect(annualizedLevels(levels("2026-01-01", "121"))!.percent).toBeCloseTo(
      10,
      1,
    );
  });

  it("adds the premium to the rate of the last complete year", () => {
    const row = (key: string, erp: string | null) => ({
      key,
      values: { implied_erp: erp, treasury_bond_rate: "0.04" },
    });
    const reading = expectedEquity([
      row("2024", "0.046"),
      row("2025", "0.0433"),
      row("2026", null),
    ]);
    expect(reading?.year).toBe("2025");
    expect(reading?.percent).toBeCloseTo(8.33, 6);
    expect(expectedEquity([])).toBeNull();
  });

  it("weighs held bonds by value and stays null without one", () => {
    const asset = (valueUsd: number, tir: number) => ({
      valueUsd,
      reaction: { kind: "dollar_bond", tir },
    });
    const book = (assets: unknown[]) => ({ assets }) as never;
    expect(heldBondYield(book([asset(300, 6), asset(100, 10)]))).toBe(7);
    expect(
      heldBondYield(book([{ valueUsd: 1, reaction: { kind: "pesos" } }])),
    ).toBeNull();
    expect(heldBondYield(null)).toBeNull();
  });

  it("reads the notes that compete and the money-market funds only", () => {
    const note = (tir: string, review: string | null = null) => ({
      reading: { tir },
      illiquid: null,
      review,
    });
    expect(
      medianNoteYield([note("6"), note("8"), note("40", "outlier")] as never),
    ).toBe(7);
    expect(medianNoteYield(null)).toBeNull();
    const fund = (kind: string, annual: string | null) => ({
      fund: { kind },
      result: annual === null ? null : { annual },
    });
    expect(
      dollarFundRange([
        fund("money_market", "1.5"),
        fund("money_market", "2"),
        fund("fixed_income", "9"),
        fund("money_market", null),
      ] as never),
    ).toEqual({ min: 1.5, max: 2 });
    expect(dollarFundRange([])).toBeNull();
  });
});
