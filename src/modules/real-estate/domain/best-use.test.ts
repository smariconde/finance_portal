import { describe, expect, it } from "vitest";

import { bestUse, leanBestUse, packBestUse, unpackBestUse } from "./best-use";
import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealContext } from "./deal-cases";
import {
  dealCases,
  dealStresses,
  TEST_NO_RENT,
  TEST_RENT,
} from "./deal-cases.fixture";
import type { PurchasedObject } from "./purchased-object";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

const WHOLE_PARCEL: PurchasedObject = {
  kind: "whole_parcel",
  basis: "listing_type",
  parcel: null,
};

const ENVELOPE: BuildableEnvelope = {
  status: "computed",
  areaBasis: "parcel",
  landAreaM2: "300.00",
  footprintMaxM2: "210.00",
  fot: "2",
  fotMaxM2: "600.00",
  floors: 5,
  floorsBasis: "published",
  heightBoundM2: "1050.00",
  buildableM2: "600.00",
  binding: "fot",
  sensitivity: [
    { fot: "1.7", buildableM2: "510.00" },
    { fot: "2", buildableM2: "600.00" },
    { fot: "2.3", buildableM2: "690.00" },
  ],
};

function context(overrides: Partial<DealContext> = {}): DealContext {
  return {
    listingKey: "remax-ar.a",
    parameters: DEFAULT_DEAL_PARAMETERS,
    propertyType: "house",
    purchasedObject: WHOLE_PARCEL,
    condition: "to_renovate",
    priceUsd: 100_000,
    coveredAreaM2: 100,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1500,
    },
    band: { p25: 140_000, p50: 160_000, p75: 180_000, areaM2: 200 },
    newApartmentPerM2: { p25: 1_400, p50: 1_600, p75: 1_800 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: { medianUsdPerM2: 150, n: 4, scope: "barrio" },
    located: true,
    ...overrides,
  };
}

/** Sin alquileres en la zona salvo que el test los pida. */
function read(ctx: DealContext, rent = TEST_NO_RENT) {
  const cases = dealCases(ctx, { rent });
  return bestUse(cases, dealStresses(ctx, cases));
}

describe("best-use-2.0.0", () => {
  it("elige el negocio de mayor margen sobre el precio y deja el otro segundo", () => {
    // Con la obra en su momento (`deal-stress-4.0.0`) ampliar también deja algo.
    const reading = read(context());
    expect(reading.options).toHaveLength(3);
    const [first, second] = reading.options;
    expect(reading.best).toBe(first);
    expect(reading.second).toBe(second);
    expect(first.margin).toBeGreaterThanOrEqual(second.margin);
    for (const option of reading.options)
      expect(option.margin).toBeCloseTo(
        (option.stress.strict.maxPurchaseUsd - 100_000) / 100_000,
        12,
      );
    // Con la obra en su momento, a 1.600 USD/m² las unidades ya dejan algo
    // (el umbral de `deal-expand-1.2.0` es 1.530).
    expect(reading.discarded).toEqual([
      { kind: "parking", reason: "parking_demand_unknown" },
    ]);
  });

  it("ampliar compite cuando las unidades dejan plata", () => {
    const reading = read(
      context({ newApartmentPerM2: { p25: 2_200, p50: 2_600, p75: 3_000 } }),
    );
    expect(reading.options.map((option) => option.kind)).toContain("expand");
    expect(reading.discarded).toEqual([
      { kind: "parking", reason: "parking_demand_unknown" },
    ]);
  });

  it("el margen es negativo y es la baja que pide cuando no pasa", () => {
    const reading = read(context({ priceUsd: 1_000_000 }));
    const best = reading.best!;
    expect(best.stress.passes).toBe(false);
    expect(best.margin).toBeLessThan(0);
    expect(-best.margin).toBeCloseTo(best.stress.requiredDrop, 12);
  });

  it("vivir no compite: no está entre los negocios aunque deje más", () => {
    const ctx = context();
    const liveStress = dealStresses(ctx, dealCases(ctx)).livein;
    const reading = read(ctx);
    if (liveStress.status !== "computed") throw new Error("livein");
    const flip = reading.options.find((option) => option.kind === "flip")!;
    // Vivir siempre deja más que flip: por eso queda afuera.
    expect(liveStress.strict.maxPurchaseUsd).toBeGreaterThan(
      flip.stress.strict.maxPurchaseUsd,
    );
    expect(reading.options.map((option) => option.kind)).not.toContain(
      "livein",
    );
  });

  it("una unidad en PH no se desarrolla: el desarrollo se descarta con su motivo", () => {
    const reading = read(
      context({
        propertyType: "ph",
        purchasedObject: {
          kind: "horizontal_property_unit",
          basis: "listing_type",
          parcel: null,
        },
      }),
    );
    expect(reading.best?.kind).toBe("flip");
    expect(reading.second).toBeNull();
    expect(reading.discarded).toEqual([
      { kind: "develop", reason: "horizontal_property_unit" },
      { kind: "expand", reason: "horizontal_property_unit" },
      { kind: "parking", reason: "horizontal_property_unit" },
    ]);
  });

  it("un terreno sólo se desarrolla: flip no aplica", () => {
    const reading = read(
      context({ propertyType: "land", condition: "unknown" }),
    );
    expect(reading.best?.kind).toBe("develop");
    expect(reading.discarded).toEqual([
      { kind: "flip", reason: "not_applicable" },
      { kind: "expand", reason: "not_applicable" },
      { kind: "parking", reason: "parking_demand_unknown" },
    ]);
  });

  it("sin la banda de la propia casa no hay flip, pero sí se puede alquilar", () => {
    const ctx = context({ band: null, envelope: null });
    expect(read(ctx).discarded).toContainEqual({
      kind: "flip",
      reason: "finished_band_unavailable",
    });
    expect(read(ctx).rent).toBeNull();
    const cases = dealCases(ctx);
    const reading = bestUse(cases, dealStresses(ctx, cases));
    expect(reading.best).toBeNull();
    expect(reading.rent?.kind).toBe("rent");
  });

  it("alquilar no compite: va aparte aunque deje más que cualquier negocio", () => {
    const ctx = context({ condition: "unknown", priceUsd: 60_000 });
    const rent = {
      ...TEST_RENT,
      monthlyUsd: { p25: 3_000, p50: 4_000, p75: 5_000 },
    };
    const reading = read(ctx, rent);
    expect(reading.rent!.margin).toBeGreaterThan(reading.best!.margin);
    expect(reading.options.map((option) => option.kind)).not.toContain("rent");
    const alone = read(ctx);
    expect({ ...reading, rent: null }).toEqual(alone);
  });

  it("un negocio apagado no compite ni se descarta; alquilar sigue", () => {
    const ctx = context();
    const cases = dealCases(ctx);
    const stresses = dealStresses(ctx, cases);
    const all = bestUse(cases, stresses);
    const reading = bestUse(cases, stresses, ["develop"]);
    expect(reading.options.map((option) => option.kind)).toEqual(["develop"]);
    expect(reading.discarded).toEqual([]);
    expect(reading.rent).toEqual(all.rent);
    expect(bestUse(cases, stresses, []).best).toBeNull();
  });

  it("sin ningún negocio calculado no hay mejor uso, y cada uno dice por qué", () => {
    const reading = read(
      context({ priceUsd: null, propertyType: "retail", envelope: null }),
    );
    expect(reading.best).toBeNull();
    expect(reading.second).toBeNull();
    expect(reading.options).toEqual([]);
    expect(reading.discarded.map((discard) => discard.kind)).toEqual([
      "flip",
      "develop",
      "expand",
      "parking",
    ]);
  });

  it("a igual margen gana el orden declarado", () => {
    const ctx = context();
    const cases = dealCases(ctx, { rent: TEST_NO_RENT });
    const stresses = dealStresses(ctx, cases);
    const reading = bestUse(cases, {
      ...stresses,
      develop: stresses.flip,
    });
    expect(reading.options.map((option) => option.kind)).toEqual([
      "flip",
      "develop",
      "expand",
    ]);
  });

  it("lleva las cifras de cada negocio sin que ordenen, y se guardan con él", () => {
    const ctx = context();
    const cases = dealCases(ctx, { rent: TEST_NO_RENT });
    const stresses = dealStresses(ctx, cases);
    const figures = { investedUsd: 1, months: 6, profitUsd: 999_999 };
    const plain = bestUse(cases, stresses);
    const last = plain.options.at(-1)!.kind;
    const reading = bestUse(cases, stresses, undefined, {
      figures: { [last]: figures },
    });
    expect(reading.options.map((option) => option.kind)).toEqual(
      plain.options.map((option) => option.kind),
    );
    expect(plain.options.at(-1)).not.toHaveProperty("figures");
    const stored = unpackBestUse(packBestUse(leanBestUse(reading)));
    expect(stored.options.at(-1)!.figures).toEqual(figures);
  });
});
