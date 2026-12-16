import { describe, expect, it } from "vitest";

import {
  LISTING_QUALITY_VERSION,
  TRUSTED,
  type ListingQuality,
} from "../domain/listing-quality";
import type { OpportunityReading } from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import { readSweepDirectives } from "./sweep-directive-reading";

/** Una casa con lo que rinde alquilada; `null`, no pasa. */
const item = (
  key: string,
  rentYield: number | null,
  quality: ListingQuality = TRUSTED,
) => ({
  key,
  unitKey: `u-${key}`,
  quality,
  bestUse: {
    best: null,
    rent:
      rentYield === null
        ? null
        : { stress: { passes: rentYield >= 0.05, rentYield } },
  },
});

describe("readSweepDirectives", () => {
  it("pide una casa de cada lectura por vez: negocios por margen y rentas que pasan", () => {
    const ranked = [
      item("a", null),
      item("b", 0.04),
      item("c", 0.06),
      item("d", 0.09),
    ];
    const market = {
      listings: new Map(
        ranked.map(({ key }) => [
          key,
          {
            source: "remax-ar",
            canonicalUrl: key,
            revisions: [{ status: "active", detailSeen: false }],
          },
        ]),
      ),
      units: {
        members: new Map(ranked.map(({ key, unitKey }) => [unitKey, [key]])),
      },
    };
    const { visits } = readSweepDirectives({
      source: "remax-ar",
      market: market as unknown as ListingMarketReading,
      opportunities: { ranked } as unknown as OpportunityReading,
      portfolio: new Map(),
    });
    expect(visits.map(({ url }) => url)).toEqual(["a", "d", "b", "c"]);
  });

  it("«Revisar» no es candidato: sólo vuelve, primero, lo que la ficha resuelve (`F15-01`)", () => {
    const review = (...reasons: ListingQuality["reasons"]): ListingQuality => ({
      version: LISTING_QUALITY_VERSION,
      reasons,
    });
    const passing = { best: { stress: { passes: true, requiredDrop: 0 } } };
    const ranked = [
      { ...item("ok", null), bestUse: { ...passing, rent: null } },
      {
        ...item("unseen", null, review("bottom_percentile_unseen")),
        bestUse: { ...passing, rent: null },
      },
      {
        ...item("far", null, review("far_below_band")),
        bestUse: { ...passing, rent: null },
      },
      // Sin negocio: la ficha no lo haría pasar, no se pide.
      item("unseen-none", null, review("bottom_percentile_unseen")),
    ];
    const market = {
      listings: new Map(
        ranked.map(({ key }) => [
          key,
          {
            source: "remax-ar",
            canonicalUrl: key,
            revisions: [{ status: "active", detailSeen: false }],
          },
        ]),
      ),
      units: {
        members: new Map(ranked.map(({ key, unitKey }) => [unitKey, [key]])),
      },
    };
    const { visits } = readSweepDirectives({
      source: "remax-ar",
      market: market as unknown as ListingMarketReading,
      opportunities: { ranked } as unknown as OpportunityReading,
      portfolio: new Map(),
    });
    expect(visits.map(({ url }) => url)).toEqual(["unseen", "ok"]);
  });
});
