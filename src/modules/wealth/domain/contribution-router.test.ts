import { describe, expect, it } from "vitest";

import {
  readPlanStatus,
  routeContribution,
  type Contribution,
  type ContributionRoute,
  type PlanStatus,
} from "./contribution-router";
import type { CatalogRow } from "./fixed-income-catalog";
import type { AssetClass } from "./wealth-instrument";
import {
  policyFormSchema,
  policyFromForm,
  wealthPolicySchema,
  type PlanClass,
  type PolicyForm,
  type WealthPolicy,
} from "./wealth-policy";
import type { Holding, WealthPortfolio } from "./wealth-portfolio";

const ON = "2026-12-28";
const holding = (
  symbol: string,
  assetClass: AssetClass,
  valueUsd: number,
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
  quantity: "100",
  valueArs: String(valueUsd * 1000),
  valueUsd: String(valueUsd),
  weightPercent: null,
  result: null,
  parts: [],
  ...extra,
});
const note = (symbol: string, valueUsd: number, extra: Partial<Holding> = {}) =>
  holding(symbol, "corporate_bond", valueUsd, {
    issuer: "Emisor A",
    sector: "Energía",
    maturityDate: "2028-06-30",
    ...extra,
  });

/** Titular A opera en pesos y el B en dólares; el MEP es 1.000. */
function portfolio(
  holdings: readonly Holding[],
  cash: { ars?: number; usd?: number } = {},
  overrides: Partial<WealthPortfolio> = {},
): WealthPortfolio {
  const ars = cash.ars ?? 0;
  const usd = cash.usd ?? 0;
  const cashUsd = ars / 1000 + usd;
  const total =
    cashUsd + holdings.reduce((sum, row) => sum + Number(row.valueUsd), 0);
  const account = (holderId: string, cashArs: number, dollars: number) => ({
    holderId,
    name: `Titular ${holderId.toUpperCase()}`,
    capturedAt: "2026-12-28T15:00:00.000Z",
    totalArs: null,
    totalUsd: null,
    cashArs: String(cashArs),
    cashUsd: String(dollars),
    positionsCheck: { status: "matches" as const, differenceArs: "0" },
    equityCheck: { status: "not_available" as const, differenceArs: null },
  });
  return {
    rate: { value: "1000", on: "2026-12-26" },
    partial: false,
    missing: [],
    totalArs: String(total * 1000),
    totalUsd: String(total),
    cash: {
      ars: String(ars),
      usd: String(usd),
      totalArs: String(cashUsd * 1000),
      totalUsd: String(cashUsd),
      percent: null,
    },
    accounts: [account("a", ars, 0), account("b", 0, usd)],
    holdings,
    result: { total: null, withoutCost: [] },
    cuts: { class: [], currency: [], sector: [], issuer: [] },
    ...overrides,
  };
}
const holders = [
  { holderId: "a", name: "Titular A", currency: "ARS" as const },
  { holderId: "b", name: "Titular B", currency: "USD" as const },
];

function policy(
  targets: Partial<Record<PlanClass, string>>,
  extra: Partial<WealthPolicy> = {},
): WealthPolicy {
  return wealthPolicySchema.parse({
    classes: Object.entries(targets).map(([key, targetPercent]) => ({
      key,
      targetPercent,
      bandPoints: null,
      instrument: null,
    })),
    reserveUsd: null,
    minimumUsd: null,
    issuerCapPercent: null,
    sectorCapPercent: null,
    argentinaCapPercent: null,
    ladderYears: [],
    ...extra,
  });
}

const candidate = (
  symbol: string,
  maturityDate: string,
  extra: Partial<CatalogRow> = {},
): CatalogRow => ({
  symbol,
  species: symbol,
  issuer: `Emisor ${symbol}`,
  sector: "Energía",
  law: null,
  rating: null,
  maturityDate,
  price: "100",
  priceBasis: "traded",
  bid: null,
  ask: null,
  spreadPercent: 0.5,
  amount: 1,
  lastTradedOn: ON,
  reading: { tir: "7.00", modified: "2" } as CatalogRow["reading"],
  gap: null,
  feePercent: 0.51,
  dual: false,
  pesoYield: null,
  couponCorrected: false,
  paymentsFilled: 0,
  illiquid: null,
  review: null,
  curveGap: null,
  held: false,
  ...extra,
});

function route(
  input: {
    readonly portfolio: WealthPortfolio;
    readonly policy: WealthPolicy;
    readonly notes?: readonly CatalogRow[] | null;
  },
  contribution: Partial<Contribution> = {},
): ContributionRoute {
  const result = routeContribution({
    notes: null,
    holders,
    on: ON,
    ...input,
    contribution: {
      amount: "1000",
      currency: "USD",
      source: "new",
      ...contribution,
    },
  });
  if ("blocked" in result) throw new Error(result.blocked);
  return result;
}
const amounts = (result: ContributionRoute) =>
  Object.fromEntries(result.lines.map((line) => [line.key, line.amountUsd]));
const totalOf = (result: ContributionRoute) =>
  result.lines.reduce((sum, line) => sum + Number(line.amountUsd), 0) +
  Number(result.left?.amountUsd ?? 0);
const status = (held: WealthPortfolio, wanted: WealthPolicy): PlanStatus => {
  const result = readPlanStatus({ portfolio: held, policy: wanted, on: ON });
  if ("blocked" in result) throw new Error(result.blocked);
  return result;
};

const HALF = { global_equity: "50", corporate_bond: "50" } as const;

describe("contribution router", () => {
  it("closes the largest distance first and then levels the rest", () => {
    // Total 10.000 + 1.000: cada clase apunta a 5.500; faltan 3.500 y −2.500.
    const one = route({
      portfolio: portfolio([
        holding("SPY", "cedear_etf", 2000),
        note("AO", 8000),
      ]),
      policy: policy(HALF),
    });
    expect(amounts(one)).toEqual({ global_equity: "1000.00" });
    expect(one.lines[0]).toMatchObject({
      beforePercent: "20.0",
      afterPercent: "27.3",
      targetPercent: "50",
      reason: "distance",
    });
    // Sin cartera: faltan 500 y 500.
    expect(
      amounts(route({ portfolio: portfolio([]), policy: policy(HALF) })),
    ).toEqual({ global_equity: "500.00", corporate_bond: "500.00" });
    // 6.000 → 3.000 cada una; faltan 1.800 y 200: se nivela sólo la primera.
    const three = route(
      {
        portfolio: portfolio([
          holding("SPY", "cedear_etf", 1200),
          note("AO", 2800),
        ]),
        policy: policy(HALF),
      },
      { amount: "2000" },
    );
    expect(amounts(three)).toEqual({
      global_equity: "1800.00",
      corporate_bond: "200.00",
    });
  });

  it("never sells: a class above its target receives nothing", () => {
    const result = route({
      portfolio: portfolio([holding("SPY", "cedear_etf", 9000)]),
      policy: policy({ global_equity: "10", corporate_bond: "90" }),
    });
    expect(amounts(result)).toEqual({ corporate_bond: "1000.00" });
  });

  it("splits every cent", () => {
    const result = route(
      {
        portfolio: portfolio([]),
        policy: policy({
          global_equity: "33.33",
          corporate_bond: "33.33",
          bill: "33.34",
        }),
      },
      { amount: "100.01" },
    );
    expect(totalOf(result)).toBeCloseTo(100.01, 8);
    expect(result.left).toBeNull();
  });

  it("fills the reserve before anything else", () => {
    const wanted = policy(HALF, { reserveUsd: "700" });
    const result = route({
      portfolio: portfolio([], { usd: 100 }),
      policy: wanted,
    });
    expect(result.lines.find(({ key }) => key === "liquidity")).toMatchObject({
      amountUsd: "600.00",
      reason: "reserve",
    });
    expect(totalOf(result)).toBeCloseTo(1000, 8);
  });

  it("uses the account that works in that currency", () => {
    const input = { portfolio: portfolio([]), policy: policy(HALF) };
    expect(route(input).accounts).toEqual(["Titular B"]);
    const pesos = route(input, { currency: "ARS", amount: "500000" });
    expect(pesos).toMatchObject({
      accounts: ["Titular A"],
      amountUsd: "500.00",
    });
    expect(pesos.lines[0]).toMatchObject({
      amountUsd: "250.00",
      amount: "250000.00",
    });
    // Suma lo que se escribió, aunque el dólar no dé exacto.
    const uneven = route(
      {
        portfolio: portfolio([], {}, { rate: { value: "1532.4", on: ON } }),
        policy: policy(HALF),
      },
      { currency: "ARS", amount: "1500000.01" },
    );
    expect(uneven.lines.map((line) => line.amount)).toEqual([
      "750000.01",
      "750000.00",
    ]);
    expect(uneven.left).toBeNull();
    expect(
      routeContribution({
        ...input,
        holders: [holders[0]!],
        notes: null,
        on: ON,
        contribution: { amount: "1", currency: "USD", source: "new" },
      }),
    ).toEqual({ blocked: "no_account" });
  });

  it("does not count twice what is already in the account", () => {
    const input = {
      portfolio: portfolio([holding("SPY", "cedear_etf", 1000)], { usd: 1000 }),
      policy: policy(HALF),
    };
    const result = route(input, { source: "in_account" });
    expect(result.totalAfterUsd).toBe("2000.00");
    expect(amounts(result)).toEqual({ corporate_bond: "1000.00" });
    expect(result.lines[0]!.afterPercent).toBe("50.0");
    expect(
      routeContribution({
        ...input,
        holders,
        notes: null,
        on: ON,
        contribution: { amount: "1001", currency: "USD", source: "in_account" },
      }),
    ).toEqual({ blocked: "not_enough_cash" });
  });

  it("moves what does not fit under the Argentine cap, or leaves it out", () => {
    // Tope 45 % de 11.000 = 4.950; ya hay 4.000: entran 950.
    const held = portfolio([
      holding("SPY", "cedear_etf", 6000),
      note("AO", 4000),
    ]);
    const capped = { argentinaCapPercent: "45" };
    const moved = route({
      portfolio: held,
      policy: policy({ global_equity: "60", corporate_bond: "40" }, capped),
    });
    expect(moved.limits).toEqual([]);
    const result = route({
      portfolio: held,
      policy: policy({ global_equity: "50", corporate_bond: "50" }, capped),
    });
    expect(result.limits).toEqual(["argentina"]);
    expect(amounts(result)).toEqual({ corporate_bond: "950.00" });
    expect(result.left).toEqual({ amountUsd: "50.00", amount: "50.00" });
  });

  it("does not split into purchases below the minimum", () => {
    const targets = { global_equity: "50", corporate_bond: "30", bill: "20" };
    const result = route(
      {
        portfolio: portfolio([]),
        policy: policy(targets, { minimumUsd: "25" }),
      },
      { amount: "100" },
    );
    // Faltan 50, 30 y 20: la letra no llega; lo suyo no entra en otra clase.
    expect(amounts(result)).toEqual({
      global_equity: "50.00",
      corporate_bond: "30.00",
    });
    expect(result.left?.amountUsd).toBe("20.00");
    expect(result.limits).toEqual(["minimum"]);
    const tiny = route(
      {
        portfolio: portfolio([]),
        policy: policy(targets, { minimumUsd: "500" }),
      },
      { amount: "100" },
    );
    expect(tiny.lines).toEqual([]);
    expect(tiny.left?.amountUsd).toBe("100.00");
  });

  it("names an instrument only when the policy declares it", () => {
    const wanted = policy(HALF);
    const input = {
      portfolio: portfolio([holding("SPY", "cedear_etf", 1500)]),
    };
    const declared = {
      ...wanted,
      classes: wanted.classes.map((row) =>
        row.key === "global_equity" ? { ...row, instrument: "SPY" } : row,
      ),
    };
    // 100 unidades valen 1.500: 15 cada una.
    const equity = (result: ContributionRoute) =>
      result.lines.find(({ key }) => key === "global_equity");
    const big = { amount: "4000" };
    expect(
      equity(route({ ...input, policy: wanted }, big))?.instrument,
    ).toBeNull();
    expect(equity(route({ ...input, policy: declared }, big))).toMatchObject({
      amountUsd: "1250.00",
      instrument: { symbol: "SPY", units: "83" },
    });
    expect(
      equity(route({ portfolio: portfolio([]), policy: declared }))?.instrument,
    ).toEqual({ symbol: "SPY", units: null });
  });

  describe("notes", () => {
    const wanted = policy(HALF, {
      issuerCapPercent: "10",
      sectorCapPercent: "25",
      ladderYears: [2, 4],
    });
    const held = portfolio([
      holding("SPY", "cedear_etf", 8000),
      note("AO", 1000, { maturityDate: "2028-06-30" }),
    ]);

    it("points at the emptiest step and lists what passes, by maturity", () => {
      const result = route({
        portfolio: held,
        policy: wanted,
        notes: [
          candidate("LATE", "2030-06-30", {
            reading: { tir: "9.00" } as CatalogRow["reading"],
          }),
          candidate("SOON", "2029-06-30"),
          candidate("SHORT", "2027-12-31"),
          candidate("FULL", "2029-03-31", { issuer: "Emisor A" }),
          candidate("BEYOND", "2035-01-01"),
          candidate("DRY", "2029-01-31", { illiquid: "wide_spread" }),
        ],
      });
      // Total 10.000: el emisor A ya tiene 1.000 y no entra más; otro, 1.000.
      expect(result.notes!.overLimit).toBe(1);
      expect(
        result.notes!.rungs!.map((rung) => [
          rung.fromYears,
          rung.untilYears,
          rung.heldUsd,
          rung.emptiest,
          rung.candidates.map(({ symbol, roomUsd }) => `${symbol} ${roomUsd}`),
        ]),
      ).toEqual([
        [0, 2, "1000.00", false, ["SHORT 1000.00"]],
        [2, 4, "0.00", true, ["SOON 1000.00", "LATE 1000.00"]],
      ]);
    });

    it("gives notes only what fits in issuers and sectors", () => {
      const tight = { ...wanted, sectorCapPercent: "15" };
      // El sector admite 1.500 y ya tiene 1.000.
      const result = route({
        portfolio: held,
        policy: tight,
        notes: [candidate("SOON", "2029-06-30")],
      });
      expect(amounts(result)).toEqual({ corporate_bond: "500.00" });
      expect(result.limits).toEqual(["issuer_or_sector"]);
      expect(result.left?.amountUsd).toBe("500.00");
    });

    it("leaves the money out when no issue passes", () => {
      const result = route({
        portfolio: held,
        policy: wanted,
        notes: [candidate("BEYOND", "2035-01-01")],
      });
      expect(result.lines).toEqual([]);
      expect(result.limits).toEqual(["no_candidates"]);
      expect(result.notes!.rungs![1]!.candidates).toEqual([]);
    });

    it("does not pretend to know the issues before a catalog is read", () => {
      const result = route({ portfolio: held, policy: wanted });
      expect(amounts(result)).toEqual({ corporate_bond: "1000.00" });
      expect(result.notes).toEqual({ rungs: null, overLimit: 0 });
    });

    it("keeps out an issue without the datum a cap needs", () => {
      const result = route({
        portfolio: held,
        policy: wanted,
        notes: [candidate("NOSECTOR", "2029-06-30", { sector: null })],
      });
      expect(result.notes!.overLimit).toBe(1);
      expect(result.lines).toEqual([]);
    });
  });
});

describe("contribution router, any portfolio", () => {
  /** Mulberry32: siempre los mismos casos. */
  function random(seed: number) {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it("accounts for every cent and never breaks a limit", () => {
    const next = random(20261226);
    const whole = (max: number) => Math.floor(next() * max);
    for (let run = 0; run < 400; run += 1) {
      const equity = 10 + whole(60);
      const notes = whole(90 - equity);
      const minimum = whole(3) === 0 ? 0 : 1 + whole(300);
      const cap = 20 + whole(70);
      const held = [whole(9000), whole(9000), whole(3000)] as const;
      const amount = 1 + whole(400_000) / 100;
      const wanted = policy(
        {
          global_equity: String(equity),
          corporate_bond: String(notes),
          liquidity: String(100 - equity - notes),
        },
        {
          argentinaCapPercent: String(cap),
          issuerCapPercent: "10",
          minimumUsd: minimum === 0 ? null : String(minimum),
          reserveUsd: whole(2) === 0 ? null : String(1 + whole(2000)),
        },
      );
      const result = route(
        {
          portfolio: portfolio(
            [holding("SPY", "cedear_etf", held[0]), note("AO", held[1])],
            { usd: held[2] },
          ),
          policy: wanted,
          notes: [
            candidate("ONE", "2029-01-01"),
            candidate("TWO", "2030-01-01"),
          ],
        },
        { amount: amount.toFixed(2) },
      );
      expect(totalOf(result)).toBeCloseTo(amount, 6);
      const total = held[0] + held[1] + held[2] + amount;
      for (const line of result.lines) {
        const value = Number(line.amountUsd);
        expect(value).toBeGreaterThan(0);
        if (line.key !== "liquidity") {
          expect(value).toBeGreaterThanOrEqual(minimum);
        }
        if (line.key === "corporate_bond") {
          expect(held[1] + value).toBeLessThanOrEqual(
            (total * Math.min(cap, notes)) / 100 + 0.02,
          );
          // Dos emisores nuevos, cada uno hasta el 10 %.
          expect(value).toBeLessThanOrEqual(total * 0.2 + 0.02);
        }
      }
    }
  });
});

describe("plan status", () => {
  it("compares each class with its target and band", () => {
    const wanted = wealthPolicySchema.parse({
      ...policy(HALF, {
        reserveUsd: "500",
        argentinaCapPercent: "40",
        issuerCapPercent: "20",
        ladderYears: [1, 3],
      }),
      classes: [
        {
          key: "global_equity",
          targetPercent: "50",
          bandPoints: "5",
          instrument: null,
        },
        {
          key: "corporate_bond",
          targetPercent: "50",
          bandPoints: "5",
          instrument: null,
        },
      ],
    });
    const result = status(
      portfolio(
        [
          holding("SPY", "cedear_etf", 5500),
          note("AO", 3000),
          note("BO", 1000, { issuer: null }),
          holding("CHQ", "check", 100),
        ],
        { usd: 400 },
      ),
      wanted,
    );
    expect(
      result.classes.map((row) => [row.key, row.percent, row.state]),
    ).toEqual([
      ["global_equity", "55.0", "within"],
      ["corporate_bond", "40.0", "below"],
      ["liquidity", "4.0", null],
    ]);
    expect(result.outsideUsd).toBe("100.00");
    expect(result.limits).toEqual([
      {
        kind: "reserve",
        name: null,
        now: "400.00",
        limit: "500",
        broken: true,
      },
      { kind: "argentina", name: null, now: "41.0", limit: "40", broken: true },
      {
        kind: "issuer",
        name: "Emisor A",
        now: "30.0",
        limit: "20",
        broken: true,
      },
    ]);
    expect(result.rungs).toMatchObject([
      { fromYears: 0, untilYears: 1, valueUsd: "0.00", count: 0 },
      { fromYears: 1, untilYears: 3, valueUsd: "4000.00", count: 2 },
    ]);
    expect(result.unknownNotes).toEqual(["BO"]);
  });

  it("gives no percentages without the whole portfolio or its rate", () => {
    const read = (overrides: Partial<WealthPortfolio>) =>
      readPlanStatus({
        portfolio: portfolio([], {}, overrides),
        policy: policy(HALF),
        on: ON,
      });
    expect(read({ partial: true })).toEqual({ blocked: "partial" });
    expect(read({ rate: null })).toEqual({ blocked: "no_rate" });
    expect(read({ totalUsd: null })).toEqual({ blocked: "no_reading" });
  });
});

describe("policy form", () => {
  const form = (overrides: Partial<PolicyForm> = {}): PolicyForm =>
    policyFormSchema.parse({
      classes: [
        {
          key: "global_equity",
          targetPercent: "60,50",
          bandPoints: "",
          instrument: "spy",
        },
        {
          key: "corporate_bond",
          targetPercent: "39.5",
          bandPoints: "5",
          instrument: "",
        },
        { key: "bill", targetPercent: "0", bandPoints: "", instrument: "" },
        { key: "liquidity", targetPercent: "", bandPoints: "", instrument: "" },
      ],
      reserveUsd: "1500,50",
      minimumUsd: "",
      issuerCapPercent: "",
      sectorCapPercent: "",
      argentinaCapPercent: "",
      ladderYears: "2, 4 6",
      ...overrides,
    });

  it("reads commas and leaves out classes without a percentage", () => {
    expect(policyFromForm(form())).toEqual({
      ok: true,
      policy: {
        classes: [
          {
            key: "global_equity",
            targetPercent: "60.5",
            bandPoints: null,
            instrument: "SPY",
          },
          {
            key: "corporate_bond",
            targetPercent: "39.5",
            bandPoints: "5",
            instrument: null,
          },
        ],
        reserveUsd: "1500.5",
        minimumUsd: null,
        issuerCapPercent: null,
        sectorCapPercent: null,
        argentinaCapPercent: null,
        ladderYears: [2, 4, 6],
      },
    });
  });

  it("names the field that is wrong", () => {
    const failed = (overrides: Partial<PolicyForm>) => {
      const result = policyFromForm(form(overrides));
      return result.ok ? null : `${result.field}: ${result.code}`;
    };
    const [equity, notes] = form().classes;
    expect(failed({ classes: [] })).toBe("classes: empty");
    expect(failed({ classes: [equity!] })).toBe("classes: not_one_hundred");
    expect(
      failed({ classes: [equity!, { ...notes!, instrument: "YMCXO" }] }),
    ).toBe("classes.corporate_bond.instrument: note_not_declared");
    expect(failed({ classes: [{ ...equity!, bandPoints: "x" }, notes!] })).toBe(
      "classes.global_equity.bandPoints: not_a_percent",
    );
    // Un punto de miles se rechaza: leído como decimal serían 1,5 dólares.
    expect(failed({ reserveUsd: "1.500" })).toBe("reserveUsd: not_an_amount");
    expect(failed({ argentinaCapPercent: "0" })).toBe(
      "argentinaCapPercent: not_a_percent",
    );
    expect(failed({ ladderYears: "4, 2" })).toBe("ladderYears: not_a_ladder");
  });
});
