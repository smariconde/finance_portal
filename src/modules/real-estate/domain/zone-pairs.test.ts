import { describe, expect, it } from "vitest";

import type { AvmUnit } from "./avm-comparable";
import { avmUnit } from "./opportunity-ranking.fixture";
import {
  isPairArea,
  pairsQuestionSale,
  zonePairsReader,
  ZONE_PAIRS_VERSION,
  type ZonePairs,
} from "./zone-pairs";

const subject = avmUnit("remax-ar.x", { areaM2: 50, usdPerM2: 9_999 });
const pair = (index: number, overrides: Partial<AvmUnit> = {}) =>
  avmUnit(`remax-ar.p${index}`, {
    areaM2: 50,
    usdPerM2: 1_000 + index * 100,
    ...overrides,
  });
/** 1.000, 1.100, 1.200, 1.300, 1.400 USD/m²: mediana 1.200 → 60.000. */
const five = [0, 1, 2, 3, 4].map((index) => pair(index));
const read = (units: readonly AvmUnit[], p50 = 60_000) =>
  zonePairsReader([subject, ...units])(subject, p50);

describe("zone-pairs-1.0.0", () => {
  it("lleva la mediana por m² a la superficie de la casa, sin contarla a ella", () => {
    expect(ZONE_PAIRS_VERSION).toBe("zone-pairs-1.0.0");
    expect(read(five)).toEqual({
      status: "compared",
      n: 5,
      medianUsd: 60_000,
      medianUsdPerM2: 1_200,
      gap: 0,
      notice: null,
    });
    expect(read([...five, pair(5)])).toMatchObject({
      n: 6,
      medianUsd: 62_500,
    });
  });

  it("avisa desde 25 % inclusive, para los dos lados", () => {
    expect(read(five, 80_000)).toMatchObject({ gap: -0.25, notice: "below" });
    expect(read(five, 79_999)).toMatchObject({ notice: null });
    expect(read(five, 48_000)).toMatchObject({ gap: 0.25, notice: "above" });
    expect(read(five, 48_001)).toMatchObject({ notice: null });
  });

  it("con menos de cinco pares dice cuántos hay y no publica cifra", () => {
    expect(read(five.slice(1))).toEqual({ status: "too_few", n: 4 });
    expect(read([])).toEqual({ status: "too_few", n: 0 });
  });

  it("deja afuera otro tipo, otros dormitorios, otra superficie y otro barrio", () => {
    for (const other of [
      { propertyType: "house" },
      { bedrooms: 2 },
      { bedrooms: null },
      { areaM2: 60.1 },
      { areaM2: 39.9 },
      { barrio: "lejos" },
      { barrio: null },
    ] as const)
      expect(read([...five.slice(1), pair(0, other)])).toEqual({
        status: "too_few",
        n: 4,
      });
    expect(isPairArea(50, 60) && isPairArea(50, 40)).toBe(true);
  });

  it("suma los barrios que lo tocan, una vez cada uno", () => {
    const units = [...five.slice(1), pair(0, { barrio: "guemes" })];
    const near = new Map([["nueva-cordoba", ["guemes", "nueva-cordoba"]]]);
    expect(zonePairsReader(units, near)(subject, 60_000)).toMatchObject({
      status: "compared",
      n: 5,
    });
  });

  it("nombra por qué una casa no tiene pares", () => {
    const of = (overrides: Partial<AvmUnit>) =>
      zonePairsReader(five)({ ...subject, ...overrides }, 60_000);
    expect(of({ propertyType: "land" })).toMatchObject({
      reason: "not_a_home",
    });
    expect(of({ bedrooms: null })).toMatchObject({ reason: "no_bedrooms" });
    expect(of({ barrio: null })).toMatchObject({ reason: "no_barrio" });
  });

  it("sólo cuestiona los negocios que venden la casa", () => {
    const below = read(five, 90_000);
    const above: ZonePairs = read(five, 40_000);
    expect(pairsQuestionSale(below, "flip")).toBe(true);
    expect(pairsQuestionSale(below, "expand")).toBe(true);
    expect(pairsQuestionSale(below, "develop")).toBe(false);
    expect(pairsQuestionSale(below, "rent")).toBe(false);
    expect(pairsQuestionSale(above, "flip")).toBe(false);
    expect(pairsQuestionSale(undefined, "flip")).toBe(false);
    expect(pairsQuestionSale(below, null)).toBe(false);
  });
});
