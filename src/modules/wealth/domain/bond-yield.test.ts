import { describe, expect, it } from "vitest";

import { bondSchedule, type BondSchedule } from "./bond-schedule";
import { bondYield } from "./bond-yield";
import type {
  IolInstrumentSheet,
  IolSheetPayment,
} from "./iol-instrument-sheet";
import { parseIolPanel } from "./iol-panel";

const SETTLES = "2026-07-15";

const pay = (
  on: string,
  amortization = "0",
  coupon = "8",
  number: number | null = null,
): IolSheetPayment => ({ number, on, amortization, coupon });

/** Una ON inventada: 8 % semestral, vence en tres años desde la liquidación. */
const sheet = (
  overrides: Partial<IolInstrumentSheet> = {},
): IolInstrumentSheet => ({
  symbol: "XXX1O",
  subtype: "note",
  issuer: "Emisor Sintético SA",
  sector: null,
  law: "local",
  paymentCurrency: "USD",
  settlementCurrency: "USD",
  bondType: null,
  issueDate: "2026-01-15",
  maturityDate: "2028-01-15",
  rating: null,
  couponType: "fixed",
  couponFrequency: "semi_annual",
  couponRate: "0.08",
  billRate: null,
  dayCount: "30/360",
  payments: [
    pay("2026-07-15"),
    pay("2027-01-15"),
    pay("2027-07-15"),
    pay("2028-01-15", "100"),
  ],
  ...overrides,
});

const read = (value: BondSchedule) => {
  if (!value.ok) throw new Error(value.gap);
  return value;
};
const yieldOf = (
  overrides: Partial<IolInstrumentSheet>,
  price: number,
  settlesOn = SETTLES,
  feePercent?: number,
) => {
  const result = bondYield({
    schedule: read(bondSchedule(sheet(overrides), settlesOn)),
    settlesOn,
    price,
    ...(feePercent === undefined ? {} : { feePercent }),
  });
  if (!result.ok) throw new Error(result.gap);
  return result.value;
};

describe("bond schedule", () => {
  it("pays the coupon on what is still owed", () => {
    const schedule = read(
      bondSchedule(
        sheet({
          maturityDate: "2027-07-15",
          payments: [
            pay("2026-07-15", "20"),
            pay("2027-01-15", "30"),
            pay("2027-07-15", "50"),
          ],
        }),
        SETTLES,
      ),
    );
    expect(schedule.outstanding).toBe(80);
    expect(schedule.accruesFrom).toBe("2026-07-15");
    expect(schedule.flows).toEqual([
      { on: "2027-01-15", interest: 3.2, amortization: 30 },
      { on: "2027-07-15", interest: 2, amortization: 50 },
    ]);
  });

  it("reads a per-period coupon as the annual one in the header", () => {
    const schedule = read(
      bondSchedule(
        sheet({
          couponRate: "0.063",
          issueDate: "2026-07-15",
          maturityDate: "2027-07-15",
          payments: [
            pay("2027-01-15", "0", "3.125"),
            pay("2027-07-15", "100", "3.125"),
          ],
        }),
        SETTLES,
      ),
    );
    expect(schedule.couponBasis).toBe("header_annual");
    expect(schedule.currentCoupon).toBe(6.25);
    expect(schedule.flows[0]!.interest).toBeCloseTo(3.125, 10);
  });

  it("accepts the header's rounding and a public bond's step-up", () => {
    const rounded = sheet({
      couponRate: "0.088",
      maturityDate: "2026-08-15",
      payments: [pay("2026-08-15", "100", "8.75")],
    });
    expect(read(bondSchedule(rounded, SETTLES)).couponBasis).toBe("schedule");
    const stepUp = sheet({
      subtype: "bond",
      bondType: "hard_dolar",
      couponRate: "0.05",
      issueDate: "2026-07-15",
      maturityDate: "2027-07-15",
      payments: [
        pay("2027-01-15", "0", "0.75"),
        pay("2027-07-15", "100", "1.75"),
      ],
    });
    expect(read(bondSchedule(stepUp, SETTLES)).currentCoupon).toBe(0.75);
  });

  it("adds the interest payments that the numbering says are skipped", () => {
    const skipped = {
      payments: [
        pay("2026-07-15", "0", "8", 1),
        pay("2028-01-15", "100", "8", 4),
      ],
    };
    const schedule = read(bondSchedule(sheet(skipped), SETTLES));
    expect(schedule.paymentsFilled).toBe(2);
    expect(schedule.flows).toEqual(read(bondSchedule(sheet(), SETTLES)).flows);
    expect(yieldOf(skipped, 100)).toEqual(yieldOf({}, 100));
  });

  it("clamps a filled payment to the end of a shorter month", () => {
    const schedule = read(
      bondSchedule(
        sheet({
          issueDate: "2026-02-28",
          maturityDate: "2027-08-31",
          payments: [
            pay("2026-08-31", "0", "8", 1),
            pay("2027-08-31", "100", "8", 3),
          ],
        }),
        "2026-09-01",
      ),
    );
    expect(schedule.flows.map((flow) => flow.on)).toEqual([
      "2027-02-28",
      "2027-08-31",
    ]);
  });

  it.each([
    [
      "the numbers do not skip any",
      [pay("2026-07-15", "0", "8", 1), pay("2028-01-15", "100", "8", 2)],
    ],
    [
      "the dates and the numbers disagree",
      [pay("2026-07-15", "0", "8", 1), pay("2028-01-15", "100", "8", 3)],
    ],
    [
      "the coupon changes in between",
      [pay("2026-07-15", "0", "7", 1), pay("2028-01-15", "100", "8", 4)],
    ],
    ["it is the first one", [pay("2028-01-15", "100", "8", 1)]],
  ])("does not guess a skipped payment when %s", (_reason, payments) => {
    expect(bondSchedule(sheet({ payments }), SETTLES)).toEqual({
      ok: false,
      gap: "payments_missing",
    });
  });

  it.each([
    ["no_schedule", { payments: [] }],
    ["indexed", { couponType: "floating" }],
    ["indexed", { bondType: "cer" }],
    ["schedule_incomplete", { dayCount: null }],
    [
      "schedule_incomplete",
      { payments: [{ ...pay("2028-01-15"), coupon: null }] },
    ],
    ["frequency_unknown", { couponFrequency: null }],
    [
      "repeated_payment_date",
      { payments: [pay("2028-01-15", "50"), pay("2028-01-15", "50")] },
    ],
    ["schedule_ended", { payments: [pay("2026-07-15", "100")] }],
    ["schedule_misses_maturity", { maturityDate: "2035-01-15" }],
    ["amortization_not_100", { payments: [pay("2028-01-15", "340")] }],
    ["coupon_contradicts", { couponRate: "0.07" }],
    ["coupon_contradicts", { couponRate: null }],
  ] as const)("names %s", (gap, overrides) => {
    expect(bondSchedule(sheet(overrides), SETTLES)).toEqual({ ok: false, gap });
  });
});

describe("bond yield", () => {
  it("yields the coupon's own effective rate at par", () => {
    // 1,04² − 1 = 8,16 %; los semestres no miden justo medio año.
    const value = yieldOf({}, 100);
    expect(Number(value.tir)).toBeCloseTo(8.16, 1);
    expect(value).toMatchObject({
      accrued: "0.0000",
      technicalValue: "100.0000",
      parity: "100.0000",
    });
  });

  it("solves a single payment exactly", () => {
    const value = yieldOf(
      {
        couponRate: "0",
        payments: [pay("2027-07-15", "100", "0")],
        maturityDate: "2027-07-15",
      },
      80,
    );
    expect(value).toMatchObject({
      tir: "25.0000",
      macaulay: "1.0000",
      modified: "0.8000",
    });
  });

  it("accrues by each convention", () => {
    const on = "2026-08-31";
    // 46 días de 360 contra 47 de 365.
    expect(yieldOf({}, 100, on).accrued).toBe("1.0222");
    expect(yieldOf({ dayCount: "ACT/365" }, 100, on).accrued).toBe("1.0301");
  });

  it("yields less after the fee and less at a higher price", () => {
    const value = yieldOf({}, 100, SETTLES, 0.6);
    expect(Number(value.tirAfterFee)).toBeLessThan(Number(value.tir));
    expect(Number(yieldOf({}, 105).tir)).toBeLessThan(Number(value.tir));
    expect(yieldOf({}, 100).tirAfterFee).toBeNull();
  });

  it("gives no yield without a price or outside the bounds", () => {
    const schedule = read(bondSchedule(sheet(), SETTLES));
    const at = (price: number) =>
      bondYield({ schedule, settlesOn: SETTLES, price });
    expect(at(0)).toEqual({ ok: false, gap: "price_not_positive" });
    expect(at(Number.NaN)).toEqual({ ok: false, gap: "price_not_positive" });
    expect(at(0.001)).toEqual({ ok: false, gap: "yield_out_of_bounds" });
  });
});

describe("IOL panel", () => {
  const row = (symbol: string, last: string, book: string) =>
    `{"instrument":{"symbol":"${symbol}","name":"On Sintética","market":"BCBA","currency":"USD"},"quotes":{"last":${last},"volume":1251},"book":${book}}`;
  const panel = (...rows: string[]) =>
    parseIolPanel(
      new TextEncoder().encode(`{"data":[${rows.join(",")}],"error":null}`),
    );
  const book = `{"bid":{"price":100.50,"size":500},"ask":{"price":0,"size":0}}`;

  it("reads prices from their text and never a zero as a price", () => {
    expect(
      panel(row("xxx1d", "100.450", book), row("XXX2D", "0", "null")),
    ).toEqual({
      ok: true,
      value: [
        {
          symbol: "XXX1D",
          name: "On Sintética",
          currency: "USD",
          last: "100.45",
          volume: "1251",
          bid: { price: "100.5", size: "500" },
          ask: null,
        },
        expect.objectContaining({ last: null, bid: null, ask: null }),
      ],
    });
  });

  it("refuses a repeated species", () => {
    expect(panel(row("A", "1", book), row("A", "2", book)).ok).toBe(false);
  });
});

describe("bills and capitalizing bonds", () => {
  const bill = (overrides: Partial<IolInstrumentSheet> = {}) =>
    sheet({
      subtype: "bill",
      issueDate: "2026-07-31",
      maturityDate: "2026-12-30",
      couponRate: null,
      couponFrequency: null,
      dayCount: null,
      billRate: "0.02",
      payments: [],
      ...overrides,
    });

  it("pays everything at maturity, compounding by 30/360 months", () => {
    const schedule = read(bondSchedule(bill(), "2026-08-30"));
    // Cinco meses justos: 1,02 ^ 5.
    expect(schedule.flows).toHaveLength(1);
    expect(schedule.flows[0]!.on).toBe("2026-12-30");
    expect(schedule.flows[0]!.interest).toBeCloseTo(10.40808032, 8);
    const result = bondYield({
      schedule,
      settlesOn: "2026-08-30",
      price: 102,
    });
    if (!result.ok) throw new Error(result.gap);
    // 1,02 ^ 4 en 122 días, con el corrido de un mes.
    expect(Number(result.value.tir)).toBeCloseTo(
      (1.02 ** 4) ** (365 / 122) * 100 - 100,
      3,
    );
    expect(result.value.accrued).toBe("2.0000");
    expect(result.value.parity).toBe("100.0000");
  });

  it("reads a capitalizing bond's monthly rate from its yearly one", () => {
    const schedule = read(
      bondSchedule(
        bill({
          subtype: "bond",
          couponType: "zero",
          couponRate: "0.24",
          billRate: null,
        }),
        "2026-08-30",
      ),
    );
    expect(schedule.monthlyRate).toBeCloseTo(0.02, 12);
    expect(schedule.flows[0]!.interest).toBeCloseTo(10.40808032, 8);
  });

  it.each([
    ["indexed", { billRate: "0" }],
    ["indexed", { billRate: null }],
    ["indexed", { couponType: "floating" }],
    ["no_schedule", { subtype: "note" }],
    ["schedule_incomplete", { issueDate: null }],
    ["schedule_ended", { maturityDate: "2026-08-30" }],
  ] as const)("has no payment to compute: %s", (gap, overrides) => {
    expect(bondSchedule(bill(overrides), "2026-08-30")).toEqual({
      ok: false,
      gap,
    });
  });
});
