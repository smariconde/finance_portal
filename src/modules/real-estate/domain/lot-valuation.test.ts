import { describe, expect, it } from "vitest";

import { readSegment, type AvmUnit } from "./avm-comparable";
import { valueByLot, type LotSubject } from "./lot-valuation";

const WINDOW = { from: "2026-12-01", to: "2026-12-28" };

/** Casas de una sola regla: cubiertos = lote × 0,4 + 20 por dormitorio. */
const coveredOf = (lot: number, bedrooms: number) => lot * 0.4 + 20 * bedrooms;

function house(index: number): AvmUnit {
  const lot = 200 + (index % 10) * 40;
  const bedrooms = 2 + (index % 3);
  const areaM2 = coveredOf(lot, bedrooms);
  // El precio se mueve ±10 % alrededor de 900 USD por m² cubierto.
  const usdPerM2 = 900 * (0.9 + ((index * 7) % 5) * 0.05);
  return {
    key: `remax-ar.${index}`,
    propertyType: "house",
    usdPerM2,
    priceUsd: usdPerM2 * areaM2,
    areaM2,
    landAreaM2: lot,
    rooms: null,
    bedrooms,
    bathrooms: bedrooms - 1,
    parkingSpaces: null,
    ageYears: null,
    floor: null,
    amenities: [],
    condition: "unknown",
    legalFlags: [],
    detailSeen: false,
    barrio: "norte",
    landValue: null,
    month: "2026-12",
    latitude: null,
    longitude: null,
  };
}

const MEASURED = Array.from({ length: 60 }, (_, index) => house(index));

/** La tarjeta de La Voz de una casa: su lote y nada de lo cubierto. */
function card(index: number, changes: Partial<LotSubject> = {}): LotSubject {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { areaM2, usdPerM2, ...rest } = house(index);
  return { ...rest, key: `lavoz-clasificados.${index}`, ...changes };
}

const value = (
  subjects: readonly LotSubject[],
  measured: readonly AvmUnit[] = MEASURED,
) =>
  valueByLot({
    propertyType: "house",
    measured,
    subjects,
    covered: readSegment({
      propertyType: "house",
      units: measured,
      window: WINDOW,
    }),
    window: WINDOW,
  });

describe("lot-valuation-1.0.0", () => {
  it("estima los metros cubiertos cerca de los reales y dice entre cuánto y cuánto", () => {
    const [unit] = value([card(4)])!.units;
    const real = coveredOf(360, 3);
    expect(unit.areaM2 / real).toBeGreaterThan(0.93);
    expect(unit.areaM2 / real).toBeLessThan(1.07);
    expect(unit.areaEstimate!.fromM2).toBeLessThanOrEqual(unit.areaM2);
    expect(unit.areaEstimate!.toM2).toBeGreaterThanOrEqual(unit.areaM2);
    expect(unit.usdPerM2).toBeCloseTo(unit.priceUsd / unit.areaM2, 9);
  });

  it("la banda sale del lote: a igual casa, la mitad de precio cae en el fondo", () => {
    const asked = card(4).priceUsd;
    const { segment } = value([
      card(4),
      card(4, { key: "lavoz-clasificados.half", priceUsd: asked / 2 }),
    ])!;
    const normal = segment.units.get("lavoz-clasificados.4")!;
    const half = segment.units.get("lavoz-clasificados.half")!;
    expect(half.percentile).toBeLessThan(normal.percentile);
    expect(half.percentile).toBeLessThanOrEqual(5);
    expect(normal.bandTotal.p25).toBeLessThan(normal.bandTotal.p75);
    expect(normal.bandTotal.p50 / asked).toBeGreaterThan(0.8);
    expect(normal.bandTotal.p50 / asked).toBeLessThan(1.2);
  });

  it("dice que se valuó por el lote y sólo lee las estimadas", () => {
    const { segment } = value([card(4), card(9)])!;
    expect(segment.valuedBy).toBe("lot");
    expect(segment.surfaceBasis).toBe("covered");
    expect([...segment.units.keys()].sort()).toEqual([
      "lavoz-clasificados.4",
      "lavoz-clasificados.9",
    ]);
    expect(segment.n).toBe(MEASURED.length + 2);
  });

  it("sin dormitorios ni baños también valúa; sin lote, no", () => {
    expect(
      value([card(4, { bedrooms: null, bathrooms: null })])!.units,
    ).toHaveLength(1);
    expect(value([card(4, { landAreaM2: null })])).toBeNull();
    expect(value([card(4, { landAreaM2: 0 })])).toBeNull();
  });

  it("con menos de treinta casas medidas no estima nada", () => {
    expect(value([card(4)], MEASURED.slice(0, 29))).toBeNull();
    // Medidas sí, pero sin lote no enseñan cuántos metros tiene uno.
    expect(
      value(
        [card(4)],
        MEASURED.map((unit) => ({ ...unit, landAreaM2: null })),
      ),
    ).toBeNull();
  });

  it("es determinista: el orden de entrada no cambia nada", () => {
    const one = value([card(4), card(9)])!;
    const other = value([card(9), card(4)], [...MEASURED].reverse())!;
    expect(one.segment.units.get("lavoz-clasificados.4")).toEqual(
      other.segment.units.get("lavoz-clasificados.4"),
    );
  });
});
