import { expandCase } from "./deal-expand";
import { parkingCase } from "./deal-parking";
import { describe, expect, it } from "vitest";

import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
} from "./deal-cases";
import { summarizeDeals, type DealRow } from "./deals-summary";
import type { PurchasedObject } from "./purchased-object";

const WHOLE_PARCEL: PurchasedObject = {
  kind: "whole_parcel",
  basis: "listing_type",
  parcel: null,
};

const BASE: DealContext = {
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
  envelope: {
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
    sensitivity: [{ fot: "2", buildableM2: "600.00" }],
  },
  located: true,
  barrioIncidence: null,
};

function row(
  key: string,
  overrides: Partial<DealContext> = {},
  farBelowBand = false,
): DealRow {
  const context = { ...BASE, listingKey: key, ...overrides };
  return {
    key,
    propertyType: context.propertyType,
    barrio: "centro",
    priceUsd: context.priceUsd,
    farBelowBand,
    liveIn: liveInCase(context),
    flip: flipCase(context),
    develop: developCase(context),
    expand: expandCase(context),
    parking: parkingCase(context, {
      rent: null,
      peers: 0,
      roofRequired: false,
    }),
  };
}

const ROWS = [
  row("remax-ar.cheap", { priceUsd: 60_000 }),
  row("remax-ar.mid", { priceUsd: 100_000 }),
  row("remax-ar.dear", { priceUsd: 160_000 }),
  row("remax-ar.typo", { priceUsd: 10_000 }, true),
  row("remax-ar.apartment", { propertyType: "apartment" }),
  row("remax-ar.nofx", { icc: null }),
];

describe("deals-summary-1.1.0", () => {
  it("vivir ordena de la diferencia más negativa a la más positiva", () => {
    const summary = summarizeDeals({
      kind: "livein",
      rows: ROWS,
      includeFarBelow: false,
    });
    expect(summary.ranked.map((item) => item.row.key)).toEqual([
      "remax-ar.cheap",
      "remax-ar.apartment",
      "remax-ar.mid",
      "remax-ar.dear",
    ]);
    expect(summary.hiddenFarBelow).toBe(1);
    expect(summary.gaps).toEqual({ fx_unavailable: 1 });
    // Barata, departamento y media remodelan por menos de lo que cuesta terminada.
    expect(summary.favorable).toBe(3);
  });

  it("el precio a revisar entra sólo si se pide, y entonces encabeza", () => {
    const summary = summarizeDeals({
      kind: "flip",
      rows: ROWS,
      includeFarBelow: true,
    });
    expect(summary.ranked[0].row.key).toBe("remax-ar.typo");
    expect(summary.hiddenFarBelow).toBe(0);
    const scores = summary.ranked.map((item) => item.score!);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("desarrollo ordena por oferta máxima sobre precio y no cuenta lo que no aplica", () => {
    const summary = summarizeDeals({
      kind: "develop",
      rows: ROWS,
      includeFarBelow: false,
    });
    expect(summary.ranked.map((item) => item.row.key)).toEqual([
      "remax-ar.cheap",
      "remax-ar.mid",
      "remax-ar.dear",
    ]);
    // El departamento no tiene lote: no es un faltante.
    expect(summary.gaps).toEqual({ fx_unavailable: 1 });
    const first = summary.ranked[0];
    expect(first.score).toBe(first.result.maxOfferUsd / 60_000);
  });
});
