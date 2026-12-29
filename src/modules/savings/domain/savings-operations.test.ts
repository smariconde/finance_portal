import { describe, expect, it } from "vitest";

import {
  syntheticMovement,
  syntheticSavingsHistory,
  syntheticSavingsReading,
} from "../infrastructure/synthetic-savings";

import {
  checkUnits,
  collectedSavings,
  savingsOperations,
} from "./savings-operations";

const COSTS = { price: "-1", currency: "ARS" } as const;
const only = (...rows: Parameters<typeof syntheticMovement>[0][]) => {
  const operations = savingsOperations(
    rows.map((row) => syntheticMovement(row)),
  );
  expect(operations).toHaveLength(1);
  return operations[0]!;
};

describe("savingsOperations", () => {
  it("una compra en dólares y sus gastos en pesos son una operación", () => {
    const trade = {
      text: "Boleto / 1003 / COMPRA / 1 / SYN30 / usd",
      ticker: "SYN30",
      quantity: "1500",
    };
    expect(
      only(
        { ...trade, price: "0.8", currency: "USD", amount: "-1200" },
        { ...trade, ...COSTS, amount: "-900.5" },
      ),
    ).toMatchObject({
      kind: "buy",
      quantity: "1500",
      amount: "-1200",
      currency: "USD",
      costsArs: "900.5",
    });
  });

  it("dos boletos del mismo día no se juntan", () => {
    expect(
      savingsOperations([
        syntheticMovement(),
        syntheticMovement({ text: "Boleto / 1002 / COMPRA / 1 / SYNA / $" }),
      ]),
    ).toHaveLength(2);
  });

  it("un dividendo descuenta sus gastos y no mueve títulos", () => {
    const text = "Dividendo en efectivo / SYNA";
    expect(
      only(
        { text, price: "-1", currency: "USD_7000", amount: "12.5" },
        { text, ...COSTS, amount: "-310.25" },
      ),
    ).toMatchObject({
      kind: "dividend",
      quantity: null,
      amount: "12.5",
      costsArs: "310.25",
    });
  });

  it.each([
    ["Boleto / 1 / VENTA / 1 / SYNA / $", "SYNA", "sell"],
    ["Boleto / 1 / APCOLCON / 1 / X / $", null, "repo"],
    ["Dividendo en acciones / SYNA", "SYNA", "stock_dividend"],
    ["Renta / SYN30", "SYN30", "interest"],
    ["Amortización / SYN30", "SYN30", "amortization"],
    ["Recibo de Cobro / 2001", null, "deposit"],
    ["Comprobante de Pago / 2002", null, "withdrawal"],
    ["Cargo por Descubierto / 1", null, "overdraft"],
    ["Movimiento Manual / Conversión a dólar", null, "conversion"],
    ["Movimiento Manual / Ajuste", null, "unknown"],
    ["Algo nuevo / 1", "SYNA", "unknown"],
  ])("«%s» es %s", (text, ticker, kind) => {
    const operation = only({ text, ticker });
    expect(operation.kind).toBe(kind);
    // Lo que no se reconoce muestra el texto de Balanz.
    expect(operation.text).toBe(kind === "unknown" ? text : null);
  });

  it("los gastos sin su operación quedan sin clasificar, no se pierden", () => {
    expect(only({ ...COSTS, amount: "-10" })).toMatchObject({
      kind: "unknown",
      quantity: null,
      amount: "-10",
    });
  });
});

describe("collectedSavings", () => {
  it("suma por mes los últimos doce, sin mezclar dólares y pesos", () => {
    const { operations } = syntheticSavingsHistory();
    const { months, total } = collectedSavings(operations, "2026-12-29");
    expect(months).toHaveLength(12);
    expect(months[0]!.key).toBe("2026-12");
    expect(months.at(-1)!.key).toBe("2026-01");
    expect(total).toEqual({
      dividend: "12.50",
      interest: "30.00",
      amortization: "0.00",
      pesos: "-310.25",
    });
  });
});

describe("checkUnits", () => {
  const reading = syntheticSavingsReading();
  const history = syntheticSavingsHistory(reading);
  const check = (overrides: object = {}) =>
    checkUnits({
      operations: history.operations,
      coverage: history.coverage,
      openedOn: history.days[0]!.on,
      reading,
      ...overrides,
    });

  it("lo comprado menos lo vendido da lo que se tiene", () => {
    expect(check()).toEqual({ status: "matches" });
  });

  it("nombra la especie que no cierra", () => {
    expect(
      check({
        operations: history.operations.filter(
          ({ ticker, kind }) => !(ticker === "SYNA" && kind === "buy"),
        ),
      }),
    ).toEqual({ status: "differs", tickers: ["SYNA"] });
  });

  it("mientras falte historia no acusa ninguna diferencia", () => {
    const pending = { status: "pending" };
    expect(check({ coverage: null, operations: [] })).toEqual(pending);
    expect(
      check({ coverage: { ...history.coverage, from: "2026-12-01" } }),
    ).toEqual(pending);
    // La cartera se leyó después que los movimientos.
    expect(
      check({
        coverage: { ...history.coverage, readAt: "2026-12-28T20:00:00.000Z" },
      }),
    ).toEqual(pending);
  });
});
