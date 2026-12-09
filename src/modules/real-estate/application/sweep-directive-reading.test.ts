import { describe, expect, it } from "vitest";

import type { OpportunityReading } from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import { readSweepDirectives } from "./sweep-directive-reading";

/** Una casa con lo que rinde alquilada; `null`, no pasa. */
const item = (key: string, rentYield: number | null) => ({
  key,
  unitKey: `u-${key}`,
  bestUse: {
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
});
