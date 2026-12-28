import { describe, expect, it } from "vitest";

import { fitAvm, type AvmUnit } from "./avm-comparable";
import {
  barrioLandValuesOf,
  barrioPricesOf,
  isBorrowed,
  rankBarrioPrices,
} from "./barrio-prices";
import { avmUnit } from "./opportunity-ranking.fixture";

/** Casas de tamaños distintos cuyo m² sólo cambia por el tamaño y el barrio. */
const houses = (barrio: string, factor: number, n: number): AvmUnit[] =>
  Array.from({ length: n }, (_, index) => {
    const areaM2 = 80 + index * 20;
    const usdPerM2 = 1_000 * factor * (areaM2 / 120) ** -0.3;
    return avmUnit(`${barrio}.${index}`, {
      propertyType: "house",
      barrio,
      areaM2,
      usdPerM2,
      priceUsd: usdPerM2 * areaM2,
      landAreaM2: 300,
      rooms: 4,
      bathrooms: 2,
    });
  });

const NEIGHBORS = new Map([
  ["caro", ["vacio"]],
  ["vacio", ["caro"]],
  ["barato", ["solo"]],
  ["solo", ["barato"]],
]);

describe("barrio-prices-1.0.0", () => {
  const units = [...houses("caro", 1.5, 12), ...houses("barato", 0.7, 12)];
  const read = (type: "house" | "apartment", of = units, model = of) =>
    barrioPricesOf({
      type,
      units: of,
      model: fitAvm(model, NEIGHBORS, 1),
      neighbors: NEIGHBORS,
    });

  it("compara la misma casa: el más caro lo es por el lugar, no por el tamaño", () => {
    const prices = read("house");
    expect(prices.caro.value).toBeGreaterThan(prices.barato.value * 1.6);
    expect(prices.caro.own).toBe(12);
    expect(isBorrowed(prices.caro)).toBe(false);
  });

  it("un aviso cincuenta veces más barato casi no mueve al barrio", () => {
    const wrong = [
      ...units.slice(1),
      { ...units[0], usdPerM2: units[0].usdPerM2 / 50 },
    ];
    const ratio =
      read("house", wrong, units).caro.value / read("house").caro.value;
    expect(Math.abs(ratio - 1)).toBeLessThan(0.1);
  });

  it("sin avisos propios toma prestado de los que lo tocan, y lo dice", () => {
    const { vacio } = read("house");
    expect(vacio).toMatchObject({ own: 0, zone: 12 });
    expect(isBorrowed(vacio)).toBe(true);
  });

  it("un departamento no toma prestado, y sin cinco en la zona no hay valor", () => {
    const apartments = units.map((unit) => ({
      ...unit,
      propertyType: "apartment" as const,
      landAreaM2: null,
    }));
    expect(Object.keys(read("apartment", apartments))).toEqual([
      "barato",
      "caro",
    ]);
    const few = [...houses("caro", 1.5, 12), ...houses("solo", 1, 2)];
    expect(Object.keys(read("house", few))).toEqual(["caro", "vacio"]);
  });

  it("la tierra queda en sus pesos, sin contar un valor cero", () => {
    const prices = barrioLandValuesOf(
      [100, 100, 100, 0].map((value) => ({ barrio: "caro", value })),
      new Map(),
    );
    expect(prices).toEqual({ caro: { value: 100, own: 3, zone: 3 } });
    expect(barrioLandValuesOf([], NEIGHBORS)).toEqual({});
  });

  it("ordena del más caro al más barato en cinco grupos", () => {
    const ranked = rankBarrioPrices(
      Object.fromEntries(
        Array.from({ length: 10 }, (_, index) => [
          `b${index}`,
          { value: index, own: 3, zone: 3 },
        ]),
      ),
    );
    expect(ranked[0]).toMatchObject({ barrio: "b9", rank: 1, step: 4 });
    expect(ranked.at(-1)).toMatchObject({ barrio: "b0", rank: 10, step: 0 });
    expect(ranked.map(({ step }) => step)).toEqual([
      4, 4, 3, 3, 2, 2, 1, 1, 0, 0,
    ]);
    expect(rankBarrioPrices({})).toEqual([]);
  });
});
