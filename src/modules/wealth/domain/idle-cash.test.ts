import { describe, expect, it } from "vitest";

import { syntheticSnapshot } from "@/modules/wealth/infrastructure/synthetic-iol-account";

import type { FundQuote } from "./cafci-funds";
import {
  idleAmount,
  idleCash,
  idleTermAt,
  repoNet,
  type RepoRate,
} from "./idle-cash";
import type { IolBalance } from "./iol-account";

/** El miércoles 2026-12-16 a las 12 de Buenos Aires. */
const NOW = "2026-12-16T15:00:00.000Z";
const FRIDAY = "2026-12-18T15:00:00.000Z";

const balance = (t0: string, t1 = "0", t2 = "0", t3 = "0"): IolBalance => {
  const zero = { t0: "0", t1: "0", t2: "0", t3: "0" };
  return { totals: zero, available: { t0, t1, t2, t3 }, committed: zero };
};
const fund = (overrides: Partial<FundQuote> = {}): FundQuote => ({
  code: "1",
  name: "Fondo Sintético A",
  kind: "money_market",
  currency: "ARS",
  on: "2026-12-16",
  shareValue: "1000",
  monthChange: null,
  monthFrom: null,
  redemptionDays: 0,
  annualCost: "2.5",
  tradingCost: "0",
  rating: null,
  minimum: "1",
  ...overrides,
});
/** 1,32 % en 24 días. */
const measured = fund({
  on: "2026-12-17",
  monthChange: "1.32",
  monthFrom: "2026-11-23",
});
const rate = (overrides: Partial<RepoRate> = {}): RepoRate => ({
  currency: "ARS",
  days: 3,
  dueOn: "2026-12-21",
  rate: "22",
  capturedAt: FRIDAY,
  ...overrides,
});
const read = (
  ars: IolBalance,
  usd: IolBalance,
  input: Partial<Parameters<typeof idleCash>[0]> = {},
) =>
  idleCash({
    accounts: [
      {
        holderId: "a",
        name: "Titular A",
        balances: { ars, usd },
        readAt: syntheticSnapshot().capturedAt,
      },
    ],
    rates: [],
    funds: [],
    now: FRIDAY,
    ...input,
  });

describe("idle term", () => {
  it("counts to the next day that settles", () => {
    expect(idleTermAt(NOW)).toEqual({
      from: "2026-12-16",
      until: "2026-12-17",
      days: 1,
    });
    // Un viernes son tres días.
    expect(idleTermAt(FRIDAY)).toMatchObject({ until: "2026-12-21", days: 3 });
    // El 24 no liquida, el 25 es feriado: del 23 al 28, como lo informó IOL.
    expect(idleTermAt("2026-12-23T15:00:00.000Z")).toEqual({
      from: "2026-12-23",
      until: "2026-12-28",
      days: 5,
    });
  });

  it("starts on the next session after the close and on a weekend", () => {
    expect(idleTermAt("2026-12-18T20:00:00.000Z").from).toBe("2026-12-21");
    expect(idleTermAt("2026-12-19T15:00:00.000Z")).toEqual({
      from: "2026-12-21",
      until: "2026-12-22",
      days: 1,
    });
    // Las 23:30 de Buenos Aires ya son el día siguiente en UTC.
    expect(idleTermAt("2026-12-17T02:30:00.000Z").from).toBe("2026-12-17");
  });
});

describe("idle amount", () => {
  it("leaves out what a purchase still has to pay", () => {
    expect(idleAmount(balance("900.55"))).toBe("900.55");
    expect(idleAmount(balance("900.55", "-650.30"))).toBe("250.25");
    // La venta que entra después no cubre antes lo que hay que pagar mañana.
    expect(idleAmount(balance("100", "-120", "300"))).toBe("0.00");
  });

  it("does not count a sale that has not settled", () => {
    expect(idleAmount(balance("100", "500"))).toBe("100.00");
    // Pero sí paga una compra posterior.
    expect(idleAmount(balance("100", "500", "-450"))).toBe("100.00");
  });
});

describe("repo", () => {
  // Contrastado con `Decimal` de Python.
  it("takes commission, market fee and VAT off the exact days", () => {
    expect(repoNet("1000000", "ARS", "22", 3)).toBe("1611.06");
    expect(repoNet("1000000", "ARS", "22", 1)).toBe("537.02");
  });

  it("goes negative when the costs win", () => {
    expect(repoNet("5000", "USD", "0.3", 3)).toBe("-0.17");
  });

  it("uses the rate of this term, else the last one, else says why", () => {
    const cash = [balance("1000000"), balance("0")] as const;
    const repo = (rates: RepoRate[]) =>
      read(...cash, { rates }).rows[0]!.exits[0]!;
    expect(
      repo([rate(), rate({ dueOn: "2026-12-18", rate: "30" })]),
    ).toMatchObject({
      net: "1611.06",
      netAnnual: "19.60",
      grossAnnual: "22",
      on: "2026-12-18",
      gap: null,
    });
    expect(
      repo([
        rate({ rate: null }),
        rate({ dueOn: "2026-12-17", capturedAt: NOW, rate: "22" }),
      ]),
    ).toMatchObject({ net: "1611.06", on: "2026-12-16" });
    // Leída sin tasa no es lo mismo que todavía no leída.
    expect(repo([rate({ rate: null })])).toMatchObject({
      net: null,
      gap: "no_rate",
    });
    expect(repo([])).toMatchObject({ net: null, gap: "not_asked" });
    expect(
      repo([rate({ capturedAt: "2026-12-10T15:00:00.000Z" })]),
    ).toMatchObject({ net: null, gap: "stale_rate" });
    // Dos centavos no alcanzan para decir cuánto es por año: (0,3 − 0,4 × 1,21 −
    // 0,045 × 365/90 × 1,21) = −0,4048.
    expect(
      read(balance("0"), balance("310"), {
        rates: [rate({ currency: "USD", rate: "0.3" })],
      }).rows[0]!.exits[0],
    ).toMatchObject({ net: "-0.01", netAnnual: "-0.40" });
    // Una tasa en dólares no sirve para pesos.
    expect(repo([rate({ currency: "USD" })])).toMatchObject({
      gap: "not_asked",
    });
  });
});

describe("funds", () => {
  const cash = [balance("1000000"), balance("0")] as const;
  const exitOf = (funds: FundQuote[]) =>
    read(...cash, { funds }).rows[0]!.exits[1]!;

  it("projects the last month over the term", () => {
    expect(exitOf([measured])).toEqual({
      kind: "fund",
      name: "Fondo Sintético A",
      net: "1640.55",
      netAnnual: "19.96",
      grossAnnual: null,
      on: "2026-12-17",
      gap: null,
    });
  });

  it("never offers a fund that can fall, takes days or charges as liquidity", () => {
    for (const change of [
      { kind: "fixed_income" },
      { kind: "mixed" },
      { redemptionDays: 1 },
      { tradingCost: "0.5" },
      { minimum: "2000000" },
      { currency: "USD" },
    ] as const) {
      expect(
        exitOf([{ ...measured, ...change }]),
        JSON.stringify(change),
      ).toMatchObject({ net: null, gap: "no_fund" });
    }
  });

  it("measures between two stored values when the sheet has no change", () => {
    const history = [
      fund({ on: "2026-11-23", shareValue: "1000" }),
      fund({ on: "2026-12-10", shareValue: "1009" }),
      fund({ on: "2026-12-17", shareValue: "1013.2" }),
    ];
    expect(exitOf(history)).toMatchObject({ net: "1640.55", gap: null });
    expect(exitOf(history.slice(1))).toMatchObject({
      name: "Fondo Sintético A",
      net: null,
      gap: "no_return",
    });
  });

  it("keeps the published change while the next day is missing", () => {
    expect(
      exitOf([measured, fund({ on: "2026-12-18", shareValue: "1001" })]),
    ).toMatchObject({ net: "1640.55", on: "2026-12-17" });
  });

  it("does not annualize the first days of a month nor use an old value", () => {
    expect(exitOf([{ ...measured, monthFrom: "2026-12-10" }])).toMatchObject({
      gap: "no_return",
    });
    expect(
      exitOf([{ ...measured, on: "2026-12-09", monthFrom: "2026-11-15" }]),
    ).toMatchObject({ gap: "no_fund" });
  });

  it("lists every dollar fund by return, with what it is", () => {
    const { dollarFunds } = read(...cash, {
      funds: [
        fund({ code: "2", name: "B", currency: "USD" }),
        { ...measured, code: "3", name: "C", currency: "USD", kind: "mixed" },
        measured,
      ],
    });
    expect(
      dollarFunds.map(({ fund: { name }, result }) => [name, result]),
    ).toEqual([
      ["C", { annual: "22.07", from: "2026-11-23", on: "2026-12-17" }],
      ["B", null],
    ]);
  });
});

describe("rows", () => {
  it("shows a currency only from the declared minimum", () => {
    expect(read(balance("99999.99"), balance("99.99")).rows).toEqual([]);
    const { rows } = read(balance("100000"), balance("100"));
    expect(rows.map((row) => [row.currency, row.exits.length])).toEqual([
      ["ARS", 2],
      ["USD", 3],
    ]);
    expect(rows[1]!.exits[2]).toMatchObject({
      kind: "remunerated",
      net: null,
      gap: "rate_not_published",
    });
  });

  it("skips an account that was never read", () => {
    const accounts = [
      { holderId: "a", name: "A", balances: null, readAt: null },
    ];
    expect(read(balance("1"), balance("1"), { accounts }).rows).toEqual([]);
  });
});
