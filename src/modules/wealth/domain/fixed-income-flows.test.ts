import { describe, expect, it } from "vitest";

import { syntheticPosition } from "@/modules/wealth/infrastructure/synthetic-iol-account";

import { cashReuse } from "./cash-reuse";
import {
  buildFixedIncomeFlows,
  type FlowAccount,
  type FlowPayment,
} from "./fixed-income-flows";
import { holdingHistoryOf } from "./holding-history";
import { indexBook, type IndexBook } from "./index-book";
import type { IolPosition } from "./iol-account";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import type { IolMovement } from "./iol-movements";

/** Cuentas, emisiones y cobros inventados. */
const TODAY = "2027-03-10";
const note = (
  overrides: Partial<IolInstrumentSheet> = {},
): IolInstrumentSheet => ({
  symbol: "FIX1O",
  subtype: "note",
  issuer: "Emisor Sintético SA",
  sector: "energia",
  law: "local",
  paymentCurrency: "USD",
  settlementCurrency: "USD",
  bondType: "hard_dolar",
  issueDate: "2026-03-01",
  maturityDate: "2028-03-01",
  rating: null,
  couponType: "fixed",
  couponFrequency: "semi_annual",
  couponRate: "0.08",
  billRate: null,
  dayCount: "30/360",
  payments: [
    { number: 1, on: "2026-09-01", amortization: "0", coupon: "8" },
    { number: 2, on: "2027-03-01", amortization: "0", coupon: "8" },
    { number: 3, on: "2027-09-01", amortization: "50", coupon: "8" },
    { number: 4, on: "2028-03-01", amortization: "50", coupon: "8" },
  ],
  ...overrides,
});
const cerBond = note({
  symbol: "TX99",
  subtype: "bond",
  issuer: "República Argentina",
  sector: "soberano",
  paymentCurrency: "ARS",
  settlementCurrency: "ARS",
  bondType: "cer",
});
const position = (symbol: string, quantity: string): IolPosition =>
  syntheticPosition({
    symbol,
    quantity,
    type: symbol.endsWith("O") ? "obligaciones_negociables" : "bonos",
    assetClass: "",
    lotSize: "100",
  });
const move = (overrides: Partial<IolMovement>): IolMovement => ({
  kind: "operation",
  externalId: `${overrides.type}-${overrides.on}-${overrides.amount}`,
  ticketId: null,
  on: TODAY,
  settlesOn: null,
  type: "Pago de Renta",
  status: "terminada",
  currency: "USD",
  accountType: null,
  symbol: null,
  description: null,
  quantity: null,
  price: null,
  amount: null,
  fees: null,
  ...overrides,
});
const account = (
  positions: readonly IolPosition[],
  overrides: Partial<FlowAccount> = {},
): FlowAccount => ({
  holderId: "a",
  name: "Titular A",
  positions,
  history: holdingHistoryOf([
    { on: "2027-02-26", positions },
    { on: TODAY, positions },
  ]),
  movements: [],
  checkedThrough: TODAY,
  cash: { ars: "0", usd: "1000" },
  ...overrides,
});
const flows = (
  accounts: readonly FlowAccount[],
  options: {
    sheets?: readonly IolInstrumentSheet[];
    book?: IndexBook | null;
    on?: string;
    rate?: { value: string; on: string } | null;
  } = {},
) =>
  buildFixedIncomeFlows({
    accounts,
    sheets: new Map(
      (options.sheets ?? [note()]).map((sheet) => [sheet.symbol, sheet]),
    ),
    book: options.book ?? null,
    rate:
      options.rate === undefined ? { value: "1500", on: TODAY } : options.rate,
    on: options.on ?? TODAY,
  });
const at = (payments: readonly FlowPayment[], on: string) =>
  payments.find((row) => row.on === on)!;
const held = [position("FIX1O", "1000")];
const coupon = (overrides: Partial<IolMovement> = {}) =>
  move({ on: "2027-03-02", symbol: "FIX1D", amount: "40", ...overrides });

describe("fixed income flows", () => {
  it("promises exactly what the issue says for the held nominal", () => {
    const { payments, quarters, months, beyond } = flows([account(held)]);
    expect(at(payments, "2027-09-01")).toMatchObject({
      interest: "40.00",
      amortization: "500.00",
      currency: "USD",
      certainty: "contractual",
      pays: "both",
      state: "expected",
      paysOn: "2027-09-01",
    });
    expect(at(payments, "2028-03-01")).toMatchObject({
      interest: "20.00",
      amortization: "500.00",
    });
    expect(quarters.map(({ key }) => key)).toEqual([
      "2027-T1",
      "2027-T2",
      "2027-T3",
      "2027-T4",
      "2028-T1",
    ]);
    // Lo ya vencido no está entre lo que falta cobrar.
    expect(quarters[0]!.contractual.interest).toBe("0.00");
    expect(quarters[2]!.contractual).toEqual({
      interest: "40.00",
      amortization: "500.00",
    });
    expect(beyond).toBeNull();
    expect(months).toHaveLength(12);
    expect(months[0]!.key).toBe("2027-03");
    expect(months[6]!.contractual.interest).toBe("40.00");
  });

  it("adds the two species of an issue and keeps the holders apart", () => {
    const { payments } = flows([
      account([
        position("FIX1O", "600"),
        { ...position("FIX1D", "400"), type: "on", currency: "USD" },
      ]),
      account(held, { holderId: "b", name: "Titular B" }),
    ]);
    expect(
      payments
        .filter(({ on }) => on === "2027-09-01")
        .map(({ holder, interest }) => [holder, interest]),
    ).toEqual([
      ["Titular A", "40.00"],
      ["Titular B", "40.00"],
    ]);
  });

  it("reconciles a payment with its collection", () => {
    const { payments, loose } = flows([
      account(held, { movements: [coupon()] }),
    ]);
    expect(at(payments, "2027-03-01")).toMatchObject({
      state: "collected",
      collected: { on: "2027-03-02", currency: "USD", amount: "40.00" },
      reuse: { idle: "40.00", invested: "0.00" },
    });
    expect(loose).toEqual([]);
  });

  it("says a payment came short, and does not compare two currencies", () => {
    const short = flows([
      account(held, { movements: [coupon({ amount: "30" })] }),
    ]);
    expect(at(short.payments, "2027-03-01").state).toBe("partial");
    const pesos = flows([
      account(held, {
        movements: [coupon({ amount: "30", currency: "ARS" })],
      }),
    ]);
    expect(at(pesos.payments, "2027-03-01").state).toBe("collected");
  });

  it("calls it late only past the grace and with later movements read", () => {
    const state = (on: string, overrides: Partial<FlowAccount> = {}) =>
      at(flows([account(held, overrides)], { on }).payments, "2027-03-01")
        .state;
    // Lunes 1 más tres hábiles: el jueves 4 todavía puede llegar.
    expect(state("2027-03-04")).toBe("expected");
    expect(state("2027-03-05", { checkedThrough: "2027-03-05" })).toBe("late");
    expect(state(TODAY, { checkedThrough: "2027-03-04" })).toBe("unverified");
    expect(state(TODAY, { checkedThrough: null })).toBe("unverified");
  });

  it("ignores a cancelled collection", () => {
    const { payments } = flows([
      account(held, { movements: [coupon({ status: "Cancelada" })] }),
    ]);
    expect(at(payments, "2027-03-01").state).toBe("late");
  });

  it("uses what was held before the payment, not what is held today", () => {
    const sold = account([], {
      history: holdingHistoryOf([
        { on: "2027-02-26", positions: held },
        { on: "2027-03-03", positions: [] },
      ]),
    });
    const { payments, quarters } = flows([sold]);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ on: "2027-03-01", state: "late" });
    expect(quarters).toEqual([]);

    const bought = account(held, {
      history: holdingHistoryOf([{ on: "2027-03-02", positions: held }]),
    });
    expect(flows([bought]).payments.map(({ on }) => on)).toEqual([
      "2027-09-01",
      "2028-03-01",
    ]);
  });

  it("does not claim a delay if the issue traded after the last photo", () => {
    const { payments } = flows([
      account(held, {
        movements: [
          move({
            type: "Venta",
            on: "2027-02-27",
            symbol: "FIX1O",
            amount: "900",
          }),
        ],
      }),
    ]);
    expect(at(payments, "2027-03-01").state).toBe("unverified");
  });

  it("moves a weekend payment to the next business day", () => {
    const sheet = note({
      payments: note().payments.map((row) =>
        row.number === 3 ? { ...row, on: "2027-09-04" } : row,
      ),
    });
    expect(
      at(flows([account(held)], { sheets: [sheet] }).payments, "2027-09-04")
        .paysOn,
    ).toBe("2027-09-06");
  });

  it("never turns a dividend into a promise", () => {
    const { payments, loose, quarters } = flows([
      account([syntheticPosition({ symbol: "SPY", quantity: "10" })], {
        movements: [
          move({
            type: "Pago de Dividendos",
            on: "2027-03-05",
            symbol: "SPY",
            amount: "12.3",
          }),
        ],
      }),
    ]);
    expect(payments).toEqual([]);
    expect(quarters).toEqual([]);
    expect(loose).toMatchObject([
      { symbol: "SPY", kind: "dividend", amount: "12.30" },
    ]);
  });

  it("keeps the date and no amount when the index is missing", () => {
    const result = flows([account([position("TX99", "1000")])], {
      sheets: [cerBond],
    });
    expect(at(result.payments, "2027-09-01")).toMatchObject({
      interest: null,
      amortization: null,
      certainty: "estimated",
      state: "expected",
    });
    expect(result.withoutAmount).toEqual(["TX99"]);
    expect(result.quarters).toEqual([]);
  });

  it("adjusts by the last published CER and calls it an estimate", () => {
    const book: IndexBook = {
      ...indexBook({ cer: [], wholesale: [], tamar: [] }),
      cerRatio: (_issued, date) => (date > "2027-03-20" ? null : 2),
    };
    const { payments, quarters } = flows(
      [account([position("TX99", "1000")])],
      {
        sheets: [cerBond],
        book,
      },
    );
    expect(at(payments, "2027-09-01")).toMatchObject({
      interest: "80.00",
      amortization: "1000.00",
      certainty: "estimated",
    });
    expect(quarters[2]!.contractual.amortization).toBe("0.00");
    expect(quarters[2]!.estimated.amortization).toBe("0.67");
  });

  it("reads a fixed amount in pesos as an estimate in dollars", () => {
    const sheet = note({
      symbol: "T99Z7",
      subtype: "bill",
      issuer: "República Argentina",
      paymentCurrency: "ARS",
      settlementCurrency: "ARS",
      bondType: null,
      issueDate: "2026-12-15",
      maturityDate: "2027-12-15",
      billRate: "0.02",
      payments: [],
    });
    const holding = { ...position("T99Z7", "150000"), type: "letras" };
    const { payments, quarters } = flows([account([holding])], {
      sheets: [sheet],
    });
    const [payment] = payments;
    expect(payment).toMatchObject({
      certainty: "contractual",
      currency: "ARS",
      amortization: "150000.00",
      pays: "both",
    });
    expect(quarters.at(-1)!.estimated.amortization).toBe("100.00");
    expect(quarters.at(-1)!.contractual.amortization).toBe("0.00");
  });

  it("names what it cannot schedule", () => {
    const { withoutPayments, payments } = flows(
      [account([position("FIX1O", "10"), position("ZZZ1O", "10")])],
      { sheets: [note({ couponRate: "0.05" })] },
    );
    expect(withoutPayments).toEqual([
      { symbol: "FIX1O", gap: "coupon_contradicts" },
      { symbol: "ZZZ1O", gap: "no_sheet" },
    ]);
    expect(payments).toEqual([]);
  });

  it("adds what falls after the last quarter apart", () => {
    const sheet = note({
      maturityDate: "2036-03-01",
      couponFrequency: "annual",
      issueDate: "2026-03-01",
      payments: Array.from({ length: 10 }, (_, index) => ({
        number: index + 1,
        on: `${2027 + index}-03-01`,
        amortization: index === 9 ? "100" : "0",
        coupon: "8",
      })),
    });
    const { quarters, beyond, payments } = flows([account(held)], {
      sheets: [sheet],
    });
    expect(quarters).toHaveLength(20);
    expect(beyond!.contractual.amortization).toBe("1000.00");
    const cents = (value: string) => Math.round(Number(value) * 100);
    const total = [...quarters, beyond!].reduce(
      (sum, { contractual }) => sum + cents(contractual.interest),
      0,
    );
    expect(total).toBe(
      payments
        .filter(({ state }) => state === "expected")
        .reduce((sum, { interest }) => sum + cents(interest!), 0),
    );
  });
});

describe("cash reuse", () => {
  const collection = (key: string, on: string, amount: string) => ({
    key,
    on,
    amount,
  });
  const activity = (type: string, on: string, amount: string) =>
    move({ kind: "activity", type, on, amount });
  const run = (
    movements: readonly IolMovement[],
    balance: string,
    collections = [
      collection("old", "2027-03-01", "100"),
      collection("new", "2027-03-05", "50"),
    ],
  ) => cashReuse({ collections, movements, currency: "USD", balance });

  it("spends the oldest collection first", () => {
    const reuse = run([activity("Comp", "2027-03-06", "-120")], "30");
    expect(reuse.get("old")).toMatchObject({
      invested: "100.00",
      idle: "0.00",
    });
    expect(reuse.get("new")).toMatchObject({
      invested: "20.00",
      idle: "30.00",
    });
  });

  it("never spends a collection before it arrived", () => {
    const reuse = run([activity("Comp", "2027-03-02", "-120")], "50");
    expect(reuse.get("new")).toMatchObject({ invested: "0.00", idle: "50.00" });
  });

  it("tells a withdrawal from a purchase and skips a charge", () => {
    const reuse = run(
      [
        activity("Ext", "2027-03-06", "-100"),
        activity("P D", "2027-03-06", "-9"),
        activity("Ven", "2027-03-06", "500"),
        { ...activity("Comp", "2027-03-06", "-9"), currency: "ARS" },
      ],
      "550",
    );
    expect(reuse.get("old")).toMatchObject({ withdrawn: "100.00" });
    expect(reuse.get("new")).toMatchObject({ idle: "50.00" });
  });

  it("does not say more is idle than the balance", () => {
    const reuse = run([], "60");
    expect(reuse.get("new")).toMatchObject({ idle: "50.00" });
    expect(reuse.get("old")).toEqual({
      invested: "0.00",
      withdrawn: "0.00",
      idle: "10.00",
      unexplained: "90.00",
    });
  });
});
