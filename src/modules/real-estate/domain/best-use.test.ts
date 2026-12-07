import { describe, expect, it } from "vitest";

import { bestUse, type BestUseCases } from "./best-use";
import type { BuildableEnvelope } from "./buildable-envelope";
import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
} from "./deal-cases";
import { expandCase } from "./deal-expand";
import { parkingCase, type ParkingMarket } from "./deal-parking";
import { dealStress } from "./deal-stress";
import type { PurchasedObject } from "./purchased-object";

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
    finished: { p50: 160_000, p75: 180_000, areaM2: 200 },
    newApartmentPerM2: { p25: 1_400, p50: 1_600, p75: 1_800 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: { medianUsdPerM2: 150, n: 4, scope: "barrio" },
    located: true,
    ...overrides,
  };
}

const NO_PARKING: ParkingMarket = {
  rent: null,
  peers: 0,
  roofRequired: false,
};
const FINISHED = { p25: 140_000, p50: 160_000, p75: 180_000 };

function casesOf(
  ctx: DealContext,
  finished: typeof FINISHED | null = FINISHED,
  market: ParkingMarket = NO_PARKING,
): BestUseCases {
  const flip = flipCase(ctx);
  const develop = developCase(ctx);
  const expand = expandCase(ctx);
  const parking = parkingCase(ctx, market);
  return {
    flip: {
      result: flip,
      stress: dealStress({
        kind: "flip",
        context: ctx,
        result: flip,
        finished,
      }),
    },
    develop: {
      result: develop,
      stress: dealStress({
        kind: "develop",
        context: ctx,
        result: develop,
        finished,
      }),
    },
    expand: {
      result: expand,
      stress: dealStress({
        kind: "expand",
        context: ctx,
        result: expand,
        finished,
      }),
    },
    parking: {
      result: parking,
      stress: dealStress({
        kind: "parking",
        context: ctx,
        result: parking,
        finished,
      }),
    },
  };
}

describe("best-use-1.2.0", () => {
  it("elige el negocio de mayor margen sobre el precio y deja el otro segundo", () => {
    const reading = bestUse(casesOf(context()));
    expect(reading.options).toHaveLength(2);
    const [first, second] = reading.options;
    expect(reading.best).toBe(first);
    expect(reading.second).toBe(second);
    expect(first.margin).toBeGreaterThanOrEqual(second.margin);
    for (const option of reading.options)
      expect(option.margin).toBeCloseTo(
        (option.stress.strict.maxPurchaseUsd - 100_000) / 100_000,
        12,
      );
    // Con el departamento nuevo a 1.600 USD/m² ampliar no deja nada.
    expect(reading.discarded).toEqual([
      { kind: "expand", reason: "units_leave_nothing" },
      { kind: "parking", reason: "no_parking_market" },
    ]);
  });

  it("ampliar compite cuando las unidades dejan plata", () => {
    const reading = bestUse(
      casesOf(
        context({ newApartmentPerM2: { p25: 2_200, p50: 2_600, p75: 3_000 } }),
      ),
    );
    expect(reading.options.map((option) => option.kind)).toContain("expand");
    expect(reading.discarded).toEqual([
      { kind: "parking", reason: "no_parking_market" },
    ]);
  });

  it("el margen es negativo y es la baja que pide cuando no pasa", () => {
    const reading = bestUse(casesOf(context({ priceUsd: 1_000_000 })));
    const best = reading.best!;
    expect(best.stress.passes).toBe(false);
    expect(best.margin).toBeLessThan(0);
    expect(-best.margin).toBeCloseTo(best.stress.requiredDrop, 12);
  });

  it("vivir no compite: no está entre los negocios aunque deje más", () => {
    const ctx = context();
    const live = liveInCase(ctx);
    const liveStress = dealStress({
      kind: "livein",
      context: ctx,
      result: live,
      finished: FINISHED,
    });
    const reading = bestUse(casesOf(ctx));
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
    const reading = bestUse(
      casesOf(
        context({
          propertyType: "ph",
          purchasedObject: {
            kind: "horizontal_property_unit",
            basis: "listing_type",
            parcel: null,
          },
        }),
      ),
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
    const reading = bestUse(
      casesOf(context({ propertyType: "land", condition: "unknown" }), null),
    );
    expect(reading.best?.kind).toBe("develop");
    expect(reading.discarded).toEqual([
      { kind: "flip", reason: "not_applicable" },
      { kind: "expand", reason: "not_applicable" },
      { kind: "parking", reason: "no_parking_market" },
    ]);
  });

  it("sin la banda de la propia casa flip se descarta por el estrés", () => {
    const reading = bestUse(casesOf(context(), null));
    expect(reading.discarded).toContainEqual({
      kind: "flip",
      reason: "value_quantiles_missing",
    });
    expect(reading.best?.kind).toBe("develop");
  });

  it("sin ningún negocio calculado no hay mejor uso, y cada uno dice por qué", () => {
    const reading = bestUse(
      casesOf(
        context({ priceUsd: null, propertyType: "retail", envelope: null }),
      ),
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
    const base = casesOf(context());
    const flip = base.flip.stress;
    if (flip.status !== "computed") throw new Error("flip");
    const reading = bestUse({
      flip: base.flip,
      develop: { result: base.develop.result, stress: flip },
      expand: { result: base.expand.result, stress: flip },
      parking: { result: base.parking.result, stress: flip },
    });
    expect(reading.options.map((option) => option.kind)).toEqual([
      "flip",
      "develop",
    ]);
  });
});
