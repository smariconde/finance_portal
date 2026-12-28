import { describe, expect, it } from "vitest";

import {
  assessListing,
  listingQuality,
  needsReview,
  resolvableBySweep,
} from "./listing-quality";

const CLEAN = {
  farBelowBand: false,
  percentile: 40,
  detailSeen: false,
  surfaces: "coherent",
  belowLandValue: false,
} as const;

describe("listing-quality-1.1.0", () => {
  it("sin motivos se puede creer", () => {
    const quality = listingQuality(CLEAN);
    expect(quality.reasons).toEqual([]);
    expect(needsReview(quality)).toBe(false);
  });

  it("un percentil ≤ 5 sin ficha se revisa; con ficha o en 5,01, no", () => {
    expect(listingQuality({ ...CLEAN, percentile: 5 }).reasons).toEqual([
      "bottom_percentile_unseen",
    ]);
    expect(listingQuality({ ...CLEAN, percentile: 5.01 }).reasons).toEqual([]);
    expect(
      listingQuality({ ...CLEAN, percentile: 0, detailSeen: true }).reasons,
    ).toEqual([]);
    expect(listingQuality({ ...CLEAN, percentile: null }).reasons).toEqual([]);
  });

  it("junta todos los motivos en orden, y sólo la ficha resuelve uno", () => {
    const all = listingQuality({
      farBelowBand: true,
      percentile: 0,
      detailSeen: false,
      surfaces: "contradictory",
      belowLandValue: true,
    });
    expect(all.reasons).toEqual([
      "far_below_band",
      "bottom_percentile_unseen",
      "surfaces_incoherent",
      "below_land_value",
    ]);
    expect(resolvableBySweep(all)).toBe(false);
    expect(resolvableBySweep(listingQuality({ ...CLEAN, percentile: 1 }))).toBe(
      true,
    );
    expect(resolvableBySweep(listingQuality(CLEAN))).toBe(false);
  });

  it("sin superficie falta un dato; no es una contradicción", () => {
    expect(listingQuality({ ...CLEAN, surfaces: "missing" }).reasons).toEqual([
      "area_missing",
    ]);
  });

  it("assessListing lleva el control de tierra hasta la calidad", () => {
    const unit = {
      propertyType: "house" as const,
      priceUsd: 9_000,
      areaM2: 100,
      landAreaM2: 300,
      landValue: 100_000,
    };
    const { quality, landPlausibility } = assessListing({
      farBelowBand: false,
      percentile: 50,
      detailSeen: true,
      surfaces: "coherent",
      wholeParcel: true,
      unit,
      landRatio: { status: "measured", usdPerVutArs: 0.001, n: 40 },
    });
    expect(landPlausibility).toMatchObject({
      landUsd: 30_000,
      belowLand: true,
    });
    expect(quality.reasons).toEqual(["below_land_value"]);
    // Un PH no compra el lote: no se compara con la tierra.
    expect(
      assessListing({
        farBelowBand: false,
        percentile: 50,
        detailSeen: true,
        surfaces: "coherent",
        wholeParcel: false,
        unit,
        landRatio: { status: "measured", usdPerVutArs: 0.001, n: 40 },
      }).quality.reasons,
    ).toEqual([]);
  });
});
