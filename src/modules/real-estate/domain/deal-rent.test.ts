import { describe, expect, it } from "vitest";

import type { DealContext } from "./deal-cases";
import { TEST_NO_RENT, TEST_RENT } from "./deal-cases.fixture";
import { rentCase } from "./deal-rent";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

function context(overrides: Partial<DealContext> = {}): DealContext {
  return {
    listingKey: "remax-ar.a",
    parameters: DEFAULT_DEAL_PARAMETERS,
    propertyType: "apartment",
    purchasedObject: {
      kind: "horizontal_property_unit",
      basis: "listing_type",
      parcel: null,
    },
    condition: "unknown",
    priceUsd: 60_000,
    coveredAreaM2: 50,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1500,
    },
    band: null,
    newApartmentPerM2: null,
    apartmentPeers: null,
    envelope: null,
    barrioIncidence: null,
    located: true,
    ...overrides,
  };
}

describe("deal-rent-1.0.0", () => {
  it("renta neta sobre la compra con gastos y la obra que pide el estado", () => {
    const result = rentCase(context(), TEST_RENT);
    if (result.status !== "computed") throw new Error(result.gaps.join());
    // 600 × 12 × 0,92 × 0,85 = 5.630,4; obra 50 m² × 700 × 0,20 = 7.000.
    expect(result).toMatchObject({
      scope: "finishes",
      worksUsd: 7_000,
      netYearUsd: { p25: 4_692, p50: 5_630, p75: 6_569 },
    });
    expect(result.netYield).toBeCloseTo(5_630.4 / (60_000 * 1.07 + 7_000), 12);
  });

  it("no pide la banda de venta: la renta no revende", () => {
    expect(rentCase(context({ band: null }), TEST_RENT).status).toBe(
      "computed",
    );
  });

  it("una cochera en venta se alquila sin obra, con la ocupación de la playa", () => {
    const result = rentCase(
      context({
        propertyType: "parking",
        priceUsd: 8_000,
        coveredAreaM2: null,
        icc: null,
      }),
      {
        monthlyUsd: { p25: 50, p50: 70, p75: 90 },
        basis: "declared",
        n: null,
        peers: 3,
      },
    );
    if (result.status !== "computed") throw new Error(result.gaps.join());
    // 70 × 12 × 0,85 × 0,75 = 535,5.
    expect(result).toMatchObject({ scope: null, worksUsd: 0 });
    expect(result.netYield).toBeCloseTo(535.5 / (8_000 * 1.07), 12);
  });

  it("sin alquileres parecidos cerca no extrapola", () => {
    expect(rentCase(context(), TEST_NO_RENT)).toEqual({
      status: "unavailable",
      gaps: ["no_rent_market"],
    });
    expect(rentCase(context(), { ...TEST_RENT, peers: null })).toEqual({
      status: "unavailable",
      gaps: ["no_rent_market"],
    });
    expect(rentCase(context(), { ...TEST_RENT, monthlyUsd: null })).toEqual({
      status: "unavailable",
      gaps: ["no_rent_market"],
    });
    expect(
      rentCase(context({ propertyType: "parking" }), TEST_NO_RENT),
    ).toEqual({ status: "unavailable", gaps: ["no_parking_market"] });
  });

  it("nombra lo que falta y nunca calcula con cero", () => {
    expect(
      rentCase(
        context({ priceUsd: null, coveredAreaM2: null, icc: null }),
        TEST_RENT,
      ),
    ).toEqual({
      status: "unavailable",
      gaps: ["no_price", "no_covered_area", "fx_unavailable"],
    });
    expect(rentCase(context({ propertyType: "land" }), TEST_RENT)).toEqual({
      status: "unavailable",
      gaps: ["not_applicable"],
    });
  });

  it("el hash sigue al alquiler", () => {
    const a = rentCase(context(), TEST_RENT);
    const b = rentCase(context(), {
      ...TEST_RENT,
      monthlyUsd: { p25: 500, p50: 610, p75: 700 },
    });
    if (a.status !== "computed" || b.status !== "computed")
      throw new Error("computed");
    expect(a.inputHash).not.toBe(b.inputHash);
  });
});
