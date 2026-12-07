import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
} from "./deal-cases";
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

const FINISHED = { p25: 140_000, p50: 160_000, p75: 180_000 };

// Compra 1,07; venta 0,9475; reciclaje 100 m² × 700 × 0,75 = 52.500.
describe("deal-stress-2.0.0", () => {
  it("vivir: el p75 con la obra al costo es el máximo del caso; el estricto es p50 y obra +25 %", () => {
    const ctx = context();
    const result = liveInCase(ctx);
    if (result.status !== "computed") throw new Error(result.status);
    const stress = dealStress({
      kind: "livein",
      context: ctx,
      result,
      finished: FINISHED,
    });
    if (stress.status !== "computed") throw new Error(stress.status);
    expect(
      stress.scenarios.find((s) => s.value === "p75" && s.worksFactor === 1)
        ?.maxPurchaseUsd,
    ).toBe(result.maxPurchaseUsd);
    // (160.000 × 0,95 × 1,07 − 52.500 × 1,25) / 1,07 = 90.668.
    expect(stress.strict).toEqual({
      value: "p50",
      worksFactor: 1.25,
      maxPurchaseUsd: 90_668,
      closes: false,
    });
    expect(stress.passes).toBe(false);
    expect(stress.requiredDropUsd).toBe(9_332);
    expect(stress.requiredDrop).toBeCloseTo(0.09332, 10);
    // Cierran p50 al costo, p75 al costo y p75 con la obra +25 %.
    expect(stress.closing).toBe(3);
    expect(stress.scenarios.map((s) => s.closes)).toEqual([
      false,
      false,
      true,
      false,
      true,
      true,
    ]);
  });

  it("pasa cuando el precio no supera el máximo del estricto, sin baja", () => {
    const ctx = context({ priceUsd: 71_668 });
    // p25 con obra +25 % = 71.668: el peor escenario, así que cierran los seis.
    const result = liveInCase(ctx);
    if (result.status !== "computed") throw new Error(result.status);
    const stress = dealStress({
      kind: "livein",
      context: ctx,
      result,
      finished: FINISHED,
    });
    expect(stress).toMatchObject({
      passes: true,
      closing: 6,
      requiredDropUsd: 0,
      requiredDrop: 0,
    });
  });

  it("flip: la venta neta crece al 15 % anual en sus 6 meses", () => {
    const ctx = context();
    const result = flipCase(ctx);
    if (result.status !== "computed") throw new Error(result.status);
    const stress = dealStress({
      kind: "flip",
      context: ctx,
      result,
      finished: FINISHED,
    });
    if (stress.status !== "computed") throw new Error(stress.status);
    // 1,15^0,5 = 1,07238; (180.000 × 0,95 × 0,9475 / 1,07238 − 52.500) / 1,07.
    expect(
      stress.scenarios.find((s) => s.value === "p75" && s.worksFactor === 1)
        ?.maxPurchaseUsd,
    ).toBe(92_137);
    // Por debajo del máximo de ganancia cero del caso: exige un retorno.
    expect(result.maxPurchaseUsd).toBe(102_357);
    // (160.000 × 0,95 × 0,9475 / 1,07238 − 65.625) / 1,07 = 64.182.
    expect(stress.strict.maxPurchaseUsd).toBe(64_182);
  });

  it("desarrollo: las ventas crecen al 15 % anual en 30 meses, sin el margen del desarrollador", () => {
    const ctx = context();
    const result = developCase(ctx);
    if (result.status !== "computed") throw new Error(JSON.stringify(result));
    const stress = dealStress({
      kind: "develop",
      context: ctx,
      result,
      finished: null,
    });
    if (stress.status !== "computed") throw new Error(stress.status);
    // Ventas 600 × 0,8 × 1.600 × 0,95 × 0,9475 = 691.296 / 1,15^2,5;
    // obra 600 × 700 × 1,4 × 1,15 × 1,25 + demolición 100 × 30.
    expect(stress.strict.maxPurchaseUsd).toBe(-337_207);
    // La oferta del caso (residual con el 20 % del desarrollador) no cambia.
    expect(result.maxOfferUsd).toBe(9_421);
    expect(stress.passes).toBe(false);
  });

  it("sin caso o sin las alturas del valor terminado no hay estrés", () => {
    const ctx = context({ priceUsd: null });
    expect(
      dealStress({
        kind: "livein",
        context: ctx,
        result: liveInCase(ctx),
        finished: FINISHED,
      }),
    ).toEqual({ status: "unavailable", reason: "case_unavailable" });
    const ok = context();
    expect(
      dealStress({
        kind: "flip",
        context: ok,
        result: flipCase(ok),
        finished: null,
      }),
    ).toEqual({ status: "unavailable", reason: "value_quantiles_missing" });
  });
});
