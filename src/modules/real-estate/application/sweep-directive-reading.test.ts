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

/** Además pasa como negocio. */
const business = (key: string, rentYield: number | null) => {
  const base = item(key, rentYield);
  const best = { stress: { passes: true, requiredDrop: 0 } };
  return { ...base, bestUse: { ...base.bestUse, best } };
};

describe("readSweepDirectives", () => {
  it("pide una casa de cada lectura por vez: negocios por margen y rentas que pasan", () => {
    const ranked = [
      business("a", null),
      business("b", 0.04),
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
      opportunities: { ranked, unranked: [] } as unknown as OpportunityReading,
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
      opportunities: { ranked, unranked: [] } as unknown as OpportunityReading,
      portfolio: new Map(),
    });
    expect(visits.map(({ url }) => url)).toEqual(["unseen", "ok"]);
  });

  it("lo que no se pudo valuar por falta de ficha va antes que lo que no pasa (`F15-22`)", () => {
    const pending = (key: string, gap: number | null) => ({
      ...item(key, null),
      pendingDetail: { medianUsd: null, peers: 0, gap },
    });
    const ranked = [item("no", null), item("renta", 0.06)];
    const unranked = [
      pending("sin-pares", null),
      pending("barata", -0.4),
      item("sin-precio", null),
    ];
    const all = [...ranked, ...unranked];
    const market = {
      listings: new Map(
        all.map(({ key }) => [
          key,
          {
            source: "lavoz-clasificados",
            canonicalUrl: key,
            revisions: [{ status: "active", detailSeen: false }],
          },
        ]),
      ),
      units: {
        members: new Map(all.map(({ key, unitKey }) => [unitKey, [key]])),
      },
    };
    const { visits } = readSweepDirectives({
      source: "lavoz-clasificados",
      market: market as unknown as ListingMarketReading,
      opportunities: { ranked, unranked } as unknown as OpportunityReading,
      portfolio: new Map(),
    });
    expect(visits.map(({ url }) => url)).toEqual([
      "renta",
      "barata",
      "sin-pares",
      "no",
    ]);
  });
});
