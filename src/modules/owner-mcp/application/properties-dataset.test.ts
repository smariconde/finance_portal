import { describe, expect, it } from "vitest";

import { LISTING_VERDICTS } from "@/modules/real-estate/domain/best-use-verdict";
import {
  NO_SETTINGS,
  dealParameters,
} from "@/modules/real-estate/domain/deal-settings";
import type { BestUse } from "@/modules/real-estate/domain/best-use";
import {
  filterOpportunities,
  NO_FILTER,
  rankOpportunities,
} from "@/modules/real-estate/domain/opportunity-ranking";
import {
  NOW,
  ranked,
} from "@/modules/real-estate/domain/opportunity-ranking.fixture";

import { propertyRows, type PropertiesReading } from "./properties-dataset";

/** Un mejor uso que pasa con el margen dado. */
const passing = (margin: number) =>
  ({
    version: "best-use-2.0.0",
    best: {
      kind: "flip",
      margin,
      stress: {
        status: "computed",
        passes: true,
        requiredDrop: 0,
        almostWithin: 0.15,
        strict: { maxPurchaseUsd: 100_000 },
      },
    },
    second: null,
    options: [],
    discarded: [],
    rent: null,
  }) as unknown as BestUse;

describe("properties (F15-01)", () => {
  it("cuenta cada veredicto igual que la página; «Revisar» nunca es passes", () => {
    const opportunities = rankOpportunities({
      candidates: [
        ranked("remax-ar.ok", 30, { bestUse: passing(0.2) }),
        // Pide menos de la mitad del p25: un error del aviso, no un negocio.
        ranked("remax-ar.far", 0, {
          bestUse: passing(2),
          unit: { priceUsd: 30_000 },
        }),
        // Percentil ≤ 5 sin ficha.
        ranked("remax-ar.unseen", 3, {
          bestUse: passing(0.4),
          unit: { detailSeen: false },
        }),
        ranked("remax-ar.surfaces", 40, {
          bestUse: passing(0.1),
          signals: {
            surfacesCoherent: false,
            wholeParcel: false,
            ifFullWorks: null,
          },
        }),
      ],
      now: NOW,
      baseline: null,
    });
    const reading: PropertiesReading = {
      now: NOW,
      opportunities,
      market: {
        listings: new Map(),
        units: {
          unitOf: new Map(),
          members: new Map(),
          links: [],
          pending: [],
          dismissedInside: [],
        },
      },
      locations: new Map(),
      parameters: dealParameters(NO_SETTINGS),
      opportunitiesWith: () => opportunities,
    };
    const rows = propertyRows(reading);
    const page = filterOpportunities(opportunities, NO_FILTER).summary.verdicts;
    for (const verdict of LISTING_VERDICTS)
      expect(
        rows.filter((row) => row.verdict === verdict).length,
        verdict,
      ).toBe(page[verdict]);
    expect(page).toMatchObject({ passes: 1, review: 3 });
    expect(
      Object.fromEntries(rows.map((row) => [row.code, row.reviewReasons])),
    ).toEqual({
      ok: null,
      far: "far_below_band",
      unseen: "bottom_percentile_unseen",
      surfaces: "surfaces_incoherent",
    });
  });
});
