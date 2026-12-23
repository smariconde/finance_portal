import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealContext } from "./deal-cases";
import { parkingCase, type ParkingMarket } from "./deal-parking";
import { dealCases } from "./deal-cases.fixture";
import { dealStress } from "./deal-stress";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

const ENVELOPE: Extract<BuildableEnvelope, { status: "computed" }> = {
  status: "computed",
  areaBasis: "parcel",
  landAreaM2: "500.00",
  footprintMaxM2: "350.00",
  fot: "1",
  fotMaxM2: "500.00",
  floors: 3,
  floorsBasis: "published",
  heightBoundM2: "1050.00",
  buildableM2: "500.00",
  binding: "fot",
  sensitivity: [],
};
const MARKET: ParkingMarket = {
  rent: {
    basis: "declared",
    n: null,
    usdPerMonth: { p25: 40, p50: 60, p75: 80 },
  },
  demand: { units: 300, buildings: 9 },
  roofRequired: false,
};
function context(overrides: Partial<DealContext> = {}): DealContext {
  return {
    listingKey: "remax-ar.a",
    parameters: DEFAULT_DEAL_PARAMETERS,
    propertyType: "house",
    purchasedObject: {
      kind: "whole_parcel",
      basis: "listing_type",
      parcel: null,
    },
    condition: "good",
    priceUsd: 50_000,
    coveredAreaM2: 100,
    icc: null,
    band: null,
    newApartmentPerM2: null,
    apartmentPeers: 0,
    envelope: ENVELOPE,
    barrioIncidence: null,
    located: true,
    ...overrides,
  };
}
const computed = (ctx = context(), market = MARKET) => {
  const result = parkingCase(ctx, market);
  if (result.status !== "computed") throw new Error(result.gaps.join());
  return result;
};
const gapsOf = (ctx: DealContext, market = MARKET) => {
  const result = parkingCase(ctx, market);
  return result.status === "unavailable" ? result.gaps : null;
};

describe("deal-parking-1.1.0", () => {
  it("la cuenta a mano", () => {
    const result = computed();
    // 20 plazas × 60 × 12 × 85 % × 75 % = 9.180 por año.
    expect(result.spaces).toBe(20);
    expect(result.netYearUsd).toEqual({ p25: 6_120, p50: 9_180, p75: 12_240 });
    // 100 m² × 30 + 500 m² × 15 + 3.000 = 13.500.
    expect(result.capexUsd).toBe(13_500);
    // 9.180 ÷ (50.000 × 1,07 + 13.500).
    expect(result.yieldOnCost).toBeCloseTo(9_180 / 67_000, 12);
    expect(result.paybackYears).toBeCloseTo(13_500 / 9_180, 12);
    // (9.180 ÷ 15 % − 13.500) ÷ 1,07.
    expect(result.maxPurchaseUsd).toBe(44_579);
  });

  it("al precio máximo rinde exactamente lo exigido", () => {
    const { maxPurchaseUsd } = computed();
    expect(
      computed(context({ priceUsd: maxPurchaseUsd })).yieldOnCost,
    ).toBeCloseTo(0.15, 5);
  });

  it("techo donde se exige; un terreno no se demuele", () => {
    // 20 boxes × 12,5 m² × 70.
    expect(
      computed(context(), { ...MARKET, roofRequired: true }).capexUsd,
    ).toBe(13_500 + 17_500);
    expect(computed(context({ propertyType: "land" })).demolitionUsd).toBe(0);
  });

  it("nombra lo que falta", () => {
    expect(gapsOf(context({ priceUsd: null }))).toEqual(["no_price"]);
    expect(
      gapsOf(context(), { ...MARKET, demand: { units: 299, buildings: 9 } }),
    ).toEqual(["low_parking_demand"]);
    expect(gapsOf(context(), { ...MARKET, demand: null })).toEqual([
      "parking_demand_unknown",
    ]);
    expect(gapsOf(context(), { ...MARKET, rent: null })).toEqual([
      "fx_unavailable",
    ]);
    expect(
      gapsOf(context({ envelope: { ...ENVELOPE, landAreaM2: "249.99" } })),
    ).toEqual(["lot_too_small"]);
    expect(
      gapsOf(context({ envelope: { ...ENVELOPE, landAreaM2: "2500.01" } })),
    ).toEqual(["lot_too_large"]);
    expect(
      gapsOf(
        context({
          envelope: { status: "unavailable", reason: "land_area_missing" },
        }),
      ),
    ).toEqual(["land_area_missing"]);
    expect(gapsOf(context({ propertyType: "apartment" }))).toEqual([
      "no_own_lot",
    ]);
    expect(
      computed(context({ envelope: { ...ENVELOPE, landAreaM2: "250.00" } }))
        .spaces,
    ).toBe(10);
  });

  it("si sólo falta demanda lleva la cuenta supuesta, sin calcularse", () => {
    const real = computed();
    for (const [demand, gap] of [
      [{ units: 0, buildings: 0 }, "low_parking_demand"],
      [{ units: 299, buildings: 4 }, "low_parking_demand"],
      [null, "parking_demand_unknown"],
    ] as const) {
      const result = parkingCase(context(), { ...MARKET, demand });
      if (result.status !== "unavailable") throw new Error("must not compete");
      expect(result.gaps).toEqual([gap]);
      expect(result.assumed).toMatchObject({
        status: "computed",
        demand,
        spaces: real.spaces,
        capexUsd: real.capexUsd,
        maxPurchaseUsd: real.maxPurchaseUsd,
      });
    }
  });

  it("con cualquier otra falta no supone nada", () => {
    for (const [ctx, market] of [
      [context({ priceUsd: null }), MARKET],
      [context(), { ...MARKET, rent: null }],
      [context({ envelope: { ...ENVELOPE, landAreaM2: "249.99" } }), MARKET],
      [context({ propertyType: "apartment" }), MARKET],
    ] as const) {
      const result = parkingCase(ctx, {
        ...market,
        demand: { units: 0, buildings: 0 },
      });
      if (result.status !== "unavailable") throw new Error("must be missing");
      expect(result.assumed).toBeUndefined();
    }
  });

  it("el estricto: alquiler medio y la obra 25 % más cara", () => {
    const ctx = context();
    const stress = dealStress({
      kind: "parking",
      context: ctx,
      cases: dealCases(ctx, { parking: MARKET }),
    });
    if (stress.status !== "computed") throw new Error(stress.reason);
    // (61.200 − 16.875) ÷ 1,07.
    expect(stress.strict.maxPurchaseUsd).toBe(41_425);
    expect(stress.passes).toBe(false);
    expect(stress.closing).toBe(2);
  });

  it("el hash sigue al alquiler", () => {
    const dearer: ParkingMarket = {
      ...MARKET,
      rent: { ...MARKET.rent!, usdPerMonth: { p25: 41, p50: 61, p75: 81 } },
    };
    expect(computed(context(), dearer).inputHash).not.toBe(
      computed().inputHash,
    );
  });
});
