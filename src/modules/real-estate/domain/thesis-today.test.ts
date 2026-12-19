import { describe, expect, it } from "vitest";

import type { DealStress } from "./deal-stress";
import { FIRST_THESIS_PROPOSAL } from "./real-estate-thesis";
import { discardReturn, thesisToday, type ThesisUnit } from "./thesis-today";
import { TRUSTED } from "./listing-quality";
import { CLEAN_TITLE } from "./listing-title";

function stress(strictMax: number, price: number): DealStress {
  const drop = Math.max(0, price - strictMax);
  return {
    status: "computed",
    version: "deal-stress-4.0.0",
    kind: "livein",
    priceUsd: price,
    scenarios: [],
    scenarioCount: 0,
    closing: 0,
    strict: {
      value: "p25",
      worksFactor: 1.25,
      maxPurchaseUsd: strictMax,
      closes: price <= strictMax,
      strict: true,
    },
    passes: price <= strictMax,
    requiredDropUsd: drop,
    requiredDrop: drop / price,
    almostWithin: 0.15,
    rentYield: null,
  };
}

function unit(
  key: string,
  strictMax: number,
  overrides: Partial<ThesisUnit> = {},
): ThesisUnit {
  return {
    key,
    unitKey: `u-${key}`,
    members: [key],
    quality: TRUSTED,
    title: CLEAN_TITLE,
    propertyType: "house",
    barrio: "juniors",
    address: null,
    priceUsd: 100_000,
    percentile: 0.4,
    daysListed: 3,
    daysListedAtMost: null,
    stress: stress(strictMax, 100_000),
    bestUse: {
      version: "best-use-2.0.0",
      best: null,
      second: null,
      options: [],
      discarded: [],
      rent: null,
    },
    confidence: {
      version: "listing-confidence-1.0.0",
      passed: [],
      missing: [],
    },
    stage: null,
    discard: null,
    ...overrides,
  };
}

describe("thesis-today-1.1.0", () => {
  it("pasa, casi pasa por el umbral, cuenta el resto y pide la ficha de lo que importa", () => {
    const today = thesisToday({
      thesis: FIRST_THESIS_PROPOSAL,
      units: [
        unit("pasa-poco", 101_000),
        unit("pasa-mucho", 120_000, {
          confidence: {
            version: "listing-confidence-1.0.0",
            passed: [],
            missing: ["detail_seen"],
          },
        }),
        unit("casi-10", 90_000),
        unit("casi-15", 85_000),
        unit("lejos", 80_000),
        unit("sin-caso", 0, {
          stress: { status: "unavailable", reason: "case_unavailable" },
        }),
        unit("descartada", 120_000, {
          discard: {
            reason: "location",
            at: "2026-12-01T00:00:00.000Z",
            returned: false,
            drop: null,
          },
        }),
        unit("volvio", 95_000, {
          discard: {
            reason: "price",
            at: "2026-12-01T00:00:00.000Z",
            returned: true,
            drop: 0.08,
          },
        }),
      ],
    });
    expect(today.passes.map((row) => row.key)).toEqual([
      "pasa-mucho",
      "pasa-poco",
    ]);
    expect(today.passes[0].headroom).toBeCloseTo(0.2, 10);
    expect(today.almost.map((row) => row.key)).toEqual([
      "volvio",
      "casi-10",
      "casi-15",
    ]);
    expect(today.counts).toEqual({
      matching: 8,
      beyond: 1,
      unavailable: { case_unavailable: 1 },
      discarded: 1,
      review: 0,
    });
    expect(today.nearest.map((row) => row.key)).toEqual(["lejos"]);
    expect(today.verify).toEqual(["pasa-mucho"]);
  });

  it("un descarte vuelve sólo con una baja en la misma moneda", () => {
    const at = (amount: string, currency: "USD" | "ARS" = "USD") => ({
      amount,
      currency,
    });
    const back = discardReturn({ atDiscard: at("100000"), now: at("90000") });
    expect(back.returned).toBe(true);
    expect(back.drop).toBeCloseTo(0.1, 12);
    expect(
      discardReturn({ atDiscard: at("100000"), now: at("100000") }),
    ).toEqual({ returned: false, drop: null });
    expect(
      discardReturn({ atDiscard: at("100000"), now: at("90000", "ARS") }),
    ).toEqual({ returned: false, drop: null });
    expect(discardReturn({ atDiscard: null, now: at("1") })).toEqual({
      returned: false,
      drop: null,
    });
  });
});
