import { describe, expect, it } from "vitest";

import { syntheticSavingsReading } from "../infrastructure/synthetic-savings";

import { buildSavingsPortfolio, savingsAge } from "./savings-portfolio";
import type { SavingsPortfolioReading } from "./savings-reading";

const build = (
  overrides: Partial<SavingsPortfolioReading> = {},
  companySectors?: ReadonlyMap<string, string>,
) =>
  buildSavingsPortfolio({
    reading: syntheticSavingsReading(overrides),
    sheets: new Map(),
    companySectors,
  });

describe("buildSavingsPortfolio", () => {
  it("suma en pesos, convierte con el MEP y coincide con Balanz", () => {
    const { portfolio, check, cash } = build();
    expect(portfolio.totalArs).toBe("4310000.50");
    expect(portfolio.totalUsd).toBe("4310.00");
    expect(portfolio.cash.totalUsd).toBe("1110.00");
    expect(cash.map((row) => row.currency)).toEqual([
      "ARS",
      "USD",
      "USD_CABLE",
    ]);
    // Balanz redondea al peso: medio peso no es una diferencia.
    expect(check).toEqual({ status: "matches", differenceArs: "-0.50" });
  });

  it("el cable entra por lo que vale en pesos, no uno a uno con el MEP", () => {
    const { portfolio } = build({
      positions: [],
      cash: [{ currency: "USD_CABLE", amount: "100", rateArs: "1100" }],
      totalArs: "110000",
    });
    expect(portfolio.totalArs).toBe("110000.00");
    expect(portfolio.totalUsd).toBe("110.00");
  });

  it("muestra la diferencia con Balanz sin corregirla", () => {
    const { portfolio, check } = build({ totalArs: "4300000" });
    expect(check).toEqual({ status: "differs", differenceArs: "10000.50" });
    expect(portfolio.totalArs).toBe("4310000.50");
  });

  it("el resultado es valor menos costo; sin costo no hay resultado", () => {
    const [cedear, bond] = build().portfolio.holdings;
    expect(cedear!.result).toEqual({
      amountArs: "400000.00",
      percent: "25.00",
    });
    expect(bond!.result!.percent).toBe("-4.00");
    const [first, ...rest] = syntheticSavingsReading().positions;
    const { portfolio } = build({
      positions: [{ ...first!, costArs: "0" }, ...rest],
    });
    expect(portfolio.holdings[0]!.result).toBeNull();
    expect(portfolio.result.withoutCost).toEqual(["SYNA"]);
  });

  it("los cortes suman el total y no adivinan lo que falta", () => {
    const { portfolio } = build({}, new Map([["SYNA", "Tecnología"]]));
    for (const slices of Object.values(portfolio.cuts)) {
      const total = slices.reduce((sum, row) => sum + Number(row.valueArs), 0);
      expect(total).toBeCloseTo(4310000.5, 2);
    }
    expect(portfolio.cuts.class.map((row) => row.key)).toEqual([
      "cedear",
      "government_bond",
      "cash",
    ]);
    // Sin la ficha del bono no se sabe en qué paga ni de qué sector es.
    expect(portfolio.cuts.currency.map((row) => row.key)).toEqual([
      "usd",
      "unclassified",
      "cash",
    ]);
    expect(portfolio.cuts.sector.map((row) => row.key)).toEqual([
      "Tecnología",
      "unclassified",
      "cash",
    ]);
  });

  it("un tipo que no se conoce queda sin clasificar, con su nombre", () => {
    const [first] = syntheticSavingsReading().positions;
    const { portfolio } = build({
      positions: [{ ...first!, type: "Algo Nuevo" }],
    });
    expect(portfolio.holdings[0]).toMatchObject({
      assetClass: "unclassified",
      sourceType: "Algo Nuevo",
    });
  });

  it("un ticker terminado en D o C queda entero", () => {
    const [first] = syntheticSavingsReading().positions;
    const { portfolio } = build({
      positions: [{ ...first!, ticker: "SYND", currency: "Dólares" }],
    });
    expect(portfolio.holdings[0]!.symbol).toBe("SYND");
  });

  it("el cambio del día se calla si entró o salió plata", () => {
    expect(build().dayChange).toEqual({ amountArs: "10001", percent: "0.23" });
    expect(build({ movementsArs: "5000" }).dayChange).toBeNull();
    expect(build({ previousTotalArs: "0" }).dayChange).toBeNull();
  });

  it("un saldo negativo resta", () => {
    const { portfolio } = build({
      positions: [],
      cash: [{ currency: "ARS", amount: "-500", rateArs: "1" }],
      totalArs: "-500",
    });
    expect(portfolio.totalArs).toBe("-500.00");
    expect(portfolio.cuts.class).toEqual([]);
  });
});

describe("savingsAge", () => {
  it("avisa después de siete días", () => {
    expect(savingsAge("2026-12-29", "2026-12-29")).toEqual({
      days: 0,
      stale: false,
    });
    expect(savingsAge("2026-12-22", "2026-12-29").stale).toBe(false);
    expect(savingsAge("2026-12-21", "2026-12-29")).toEqual({
      days: 8,
      stale: true,
    });
  });
});
