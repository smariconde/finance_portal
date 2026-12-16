import { describe, expect, it } from "vitest";

import type { AvmBand } from "./avm-comparable";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";
import { homeCost, homeSearch, type HomeCandidate } from "./home-search";
import type { UnitHistory } from "./listing-price-history";
import { TRUSTED } from "./listing-quality";

const NOW = "2026-12-08T12:00:00.000Z";

const BAND = { p25: 100_000, p50: 130_000, p75: 160_000 } as AvmBand;

const COST = {
  parameters: DEFAULT_DEAL_PARAMETERS,
  priceUsd: 100_000,
  coveredAreaM2: 100,
  iccUsdPerM2: 700,
  suggested: "systems",
  scopeBasis: "published_condition",
  conditionKnown: false,
  band: { p25: 100_000, p50: 130_000, p75: 160_000 },
} as const;

function home(
  key: string,
  priceUsd: number | null,
  percentile: number | null,
  overrides: Partial<Omit<HomeCandidate, "history">> & {
    history?: Partial<UnitHistory>;
  } = {},
): HomeCandidate {
  const { history, ...rest } = overrides;
  return {
    key,
    unitKey: `u-${key}`,
    quality: TRUSTED,
    propertyType: "house",
    barrio: "juniors",
    barrioBasis: "official",
    address: null,
    priceUsd,
    coveredAreaM2: 100,
    bedrooms: 3,
    band: percentile === null ? null : BAND,
    percentile,
    cost: homeCost({ ...COST, priceUsd }),
    history: {
      firstSeenAt: "2026-11-28T00:00:00.000Z",
      lastPriceCut: null,
      seenSinceCoverageStart: false,
      ...history,
    } as UnitHistory,
    confidence: {
      version: "listing-confidence-1.0.0",
      passed: [],
      missing: [],
    },
    stage: null,
    discard: null,
    ...rest,
  };
}

describe("homeCost", () => {
  it("suma la compra con gastos y cada alcance de obra, sin pedir banda", () => {
    // 100.000 × 1,07 = 107.000; obra 100 m² × 700 × 0,20 / 0,45 / 0,75.
    expect(homeCost({ ...COST, band: null })).toMatchObject({
      status: "computed",
      purchaseUsd: 107_000,
      scopes: [
        { scope: "finishes", remodelUsd: 14_000, totalUsd: 121_000 },
        { scope: "systems", remodelUsd: 31_500, totalUsd: 138_500 },
        { scope: "full", remodelUsd: 52_500, totalUsd: 159_500 },
      ],
      suggested: "systems",
      finishedUsd: null,
    });
  });

  it("nombra lo que falta y nunca lo completa con cero", () => {
    expect(
      homeCost({
        ...COST,
        priceUsd: null,
        coveredAreaM2: 0,
        iccUsdPerM2: null,
      }),
    ).toEqual({
      status: "unavailable",
      gaps: ["no_price", "no_covered_area", "fx_unavailable"],
    });
  });
});

describe("homeSearch", () => {
  it("lista todas por percentil; los precios a revisar y lo que no tiene banda al final", () => {
    const view = homeSearch({
      now: NOW,
      homes: [
        home("sin-precio", null, null),
        home("revisar", 49_999, 1),
        home("cara", 170_000, 90),
        home("p25", 100_000, 25),
        home("oportunidad", 99_999, 24),
      ],
    });
    expect(view.rows.map((row) => row.key)).toEqual([
      "oportunidad",
      "p25",
      "cara",
      "revisar",
      "sin-precio",
    ]);
    expect(view.rows.map((row) => row.opportunity)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(view.counts.opportunities).toBe(1);
  });

  it("marca lo que entró o bajó en siete días, no lo que ya estaba al empezar el barrido", () => {
    const edge = "2026-12-01T12:00:00.000Z";
    const view = homeSearch({
      now: NOW,
      homes: [
        home("a", 110_000, 30, { history: { firstSeenAt: edge } }),
        home("b", 110_000, 31, {
          history: { firstSeenAt: "2026-12-01T11:59:59.000Z" },
        }),
        home("c", 110_000, 32, {
          history: {
            lastPriceCut: {
              from: { amount: "110000", currency: "USD" },
              to: { amount: "100000", currency: "USD" },
              fraction: "0.0909",
              at: edge,
            },
          },
        }),
        home("d", 110_000, 33, {
          history: { firstSeenAt: edge, seenSinceCoverageStart: true },
        }),
      ],
    });
    expect(view.rows.map((row) => row.enteredAt)).toEqual([
      edge,
      null,
      null,
      null,
    ]);
    expect(view.counts).toEqual({
      opportunities: 0,
      entered: 1,
      dropped: 1,
      discarded: 0,
    });
  });

  it("cuenta lo descartado que no volvió y pide la ficha de todo lo demás", () => {
    const missing = {
      version: "listing-confidence-1.0.0",
      passed: [],
      missing: ["detail_seen"],
    } as const;
    const discard = { reason: "price", at: NOW, returned: false, drop: null };
    const view = homeSearch({
      now: NOW,
      homes: [
        home("cara", 170_000, 90, { confidence: missing }),
        home("vista", 120_000, 40),
        home("fuera", 90_000, 10, {
          confidence: missing,
          discard: { ...discard, reason: "price" },
        }),
        home("volvio", 95_000, 20, {
          confidence: missing,
          discard: { ...discard, reason: "price", returned: true, drop: 0.1 },
        }),
      ],
    });
    expect(view.rows.map((row) => row.key)).toEqual([
      "volvio",
      "vista",
      "cara",
    ]);
    expect(view.counts.discarded).toBe(1);
    expect(view.verify).toEqual(["volvio", "cara"]);
  });
});
