import { describe, expect, it } from "vitest";

import type { IolMovement } from "./iol-movements";
import { collectedByMonth } from "./wealth-income";

const row = (more: Partial<IolMovement>): IolMovement => ({
  kind: "operation",
  externalId: "1",
  ticketId: null,
  on: "2026-12-10",
  settlesOn: null,
  type: "Pago de Dividendos",
  status: "terminada",
  currency: "USD",
  accountType: null,
  symbol: "FIX",
  description: null,
  quantity: null,
  price: null,
  amount: "10",
  fees: null,
  ...more,
});
const mep = new Map([["2026-12-10", "1500"]]);
const run = (movements: IolMovement[], currency: "USD" | "ARS" = "USD") =>
  collectedByMonth({ movements, mep, currency, on: "2026-12-26" });

describe("lo cobrado por mes", () => {
  it("son doce meses y el capital va aparte", () => {
    const income = run([
      row({}),
      row({ type: "Pago de Renta", amount: "3000", currency: "ARS" }),
      row({ type: "Pago de Amortización", amount: "50" }),
      row({ type: "Compra", amount: "-10" }),
      row({ on: "2025-12-31" }),
    ]);
    expect(income.months).toHaveLength(12);
    expect(income.months[0]!.key).toBe("2026-01");
    expect(income.months.at(-1)).toEqual({
      key: "2026-12",
      interest: "2.00",
      amortization: "50.00",
      dividend: "10.00",
    });
    expect(income.total.dividend).toBe("10.00");
  });
  it("en pesos usa el dólar de ese día y sin él lo cuenta aparte", () => {
    const income = run([row({}), row({ on: "2026-12-11" })], "ARS");
    expect(income.total.dividend).toBe("15000.00");
    expect(income.withoutRate).toBe(1);
  });
});
