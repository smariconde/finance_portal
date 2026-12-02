import { describe, expect, it } from "vitest";

import { listingConfidence } from "./listing-confidence";

const base = {
  precision: "portal_pin" as const,
  condition: "good" as const,
  detailSeen: true,
  photoHashes: 3,
  propertyType: "house" as const,
  coveredAreaM2: "120",
  totalAreaM2: "200",
  landAreaM2: "200",
};

describe("listing-confidence-1.0.0", () => {
  it("los cinco controles pasan con todo publicado", () => {
    expect(listingConfidence(base).missing).toEqual([]);
  });

  it("nombra lo que falta, en orden fijo", () => {
    expect(
      listingConfidence({
        ...base,
        precision: "address_block",
        condition: "unknown",
        detailSeen: false,
        photoHashes: 1,
        coveredAreaM2: null,
      }).missing,
    ).toEqual([
      "location_precise",
      "condition_known",
      "detail_seen",
      "photos",
      "surfaces_coherent",
    ]);
  });

  it("superficies: un total menor que la cubierta o cinco plantas sobre el terreno contradicen", () => {
    expect(listingConfidence({ ...base, totalAreaM2: "100" }).missing).toEqual([
      "surfaces_coherent",
    ]);
    expect(
      listingConfidence({ ...base, coveredAreaM2: "1001", totalAreaM2: null })
        .missing,
    ).toEqual(["surfaces_coherent"]);
    // Un departamento no se mide contra un terreno.
    expect(
      listingConfidence({
        ...base,
        propertyType: "apartment",
        coveredAreaM2: "1001",
        totalAreaM2: null,
      }).missing,
    ).toEqual([]);
    // Un terreno vale por su superficie de terreno.
    expect(
      listingConfidence({
        ...base,
        propertyType: "land",
        coveredAreaM2: null,
        totalAreaM2: null,
      }).missing,
    ).toEqual([]);
  });
});
