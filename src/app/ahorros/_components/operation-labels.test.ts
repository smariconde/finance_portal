import { describe, expect, it } from "vitest";

import { savingsOperations } from "@/modules/savings/domain/savings-operations";
import { syntheticMovement } from "@/modules/savings/infrastructure/synthetic-savings";

import {
  costsText,
  FILTERS,
  passes,
  signedAmount,
  unitsText,
} from "./operation-labels";

const [buy] = savingsOperations([syntheticMovement({ quantity: "10" })]);

describe("las etiquetas de un movimiento", () => {
  it.each([
    ["ARS", "-160000", "−$ 160.000"],
    ["USD", "1200", "+US$ 1.200,00"],
    ["USD_7000", "12.5", "+US$ 12,50"],
    ["USD_CABLE", "-3", "−US$ 3,00 cable"],
  ] as const)("%s %s se lee «%s»", (currency, amount, expected) => {
    expect(signedAmount({ currency, amount })).toBe(expected);
  });

  it("dice cuántos títulos y a cuánto, o nada si no movió", () => {
    expect(unitsText(buy!)).toBe("10 a $ 160.000,00");
    expect(unitsText({ ...buy!, quantity: "-0.5", price: null })).toBe(
      "0,5000",
    );
    expect(unitsText({ ...buy!, quantity: null })).toBeNull();
  });

  it("sin gastos no dice nada", () => {
    expect(costsText(buy!)).toBeNull();
    expect(costsText({ ...buy!, costsArs: "900.6" })).toBe("$ 901 de gastos");
  });

  it("lo que no se clasificó sólo se ve en «Todos»", () => {
    const unknown = { ...buy!, kind: "unknown" } as const;
    expect(
      FILTERS.filter(({ value }) => passes(unknown, value)).map(
        ({ value }) => value,
      ),
    ).toEqual(["all"]);
  });
});
