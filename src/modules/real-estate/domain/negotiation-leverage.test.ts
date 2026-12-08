import { describe, expect, it } from "vitest";

import type { UnitHistory } from "./listing-price-history";
import { negotiationLeverage } from "./negotiation-leverage";
import type { FrozenCase } from "./negotiation-log";

const BAND = { p25: 90_000, p50: 100_000, p75: 115_000 };

const HISTORY: UnitHistory = {
  version: "listing-price-history-1.2.0",
  operation: "sale",
  propertyType: "house",
  firstSeenAt: "2026-11-01T12:00:00.000Z",
  listedSince: "2026-11-01T12:00:00.000Z",
  listedAfter: null,
  daysListed: 30,
  daysListedAtMost: null,
  seenSinceCoverageStart: false,
  removed: false,
  activeListings: 2,
  currentPrice: { amount: "120000", currency: "USD" },
  initialPrice: { amount: "130000", currency: "USD" },
  priceCutCount: 1,
  priceCutTotal: "0.0769",
  priceCutTotalGap: null,
  lastPriceChangeAt: "2026-11-20T12:00:00.000Z",
  lastPriceCut: {
    from: { amount: "130000", currency: "USD" },
    to: { amount: "120000", currency: "USD" },
    fraction: "0.0769",
    at: "2026-11-20T12:00:00.000Z",
  },
  relistCount: 1,
  agencies: 2,
  duplicateSpread: "0.05",
  lastSeenAt: "2026-12-01T12:00:00.000Z",
  notSeenSince: null,
};

function frozen(
  maxPurchaseUsd: number,
  inputHash = "a".repeat(64),
): FrozenCase {
  return {
    dealCase: "livein",
    version: "deal-livein-1.0.0",
    inputHash,
    maxPurchaseUsd,
    askingUsd: 120_000,
  };
}

function leverage(
  overrides: Partial<Parameters<typeof negotiationLeverage>[0]> = {},
) {
  return negotiationLeverage({
    askingUsd: 120_000,
    band: BAND,
    percentile: 88,
    history: HISTORY,
    staleness: { stale: null, reason: "coverage_too_short", n: 300 },
    chosenCase: null,
    currentCase: null,
    ...overrides,
  });
}

describe("negotiation-leverage-1.0.0", () => {
  it("pide arriba del p50: rango del p25 al p50 y retirada en el p50", () => {
    const result = leverage();
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.range).toEqual({
      lowUsd: 90_000,
      highUsd: 100_000,
      askingBelowP25: false,
    });
    expect(result.walkAway).toMatchObject({
      usd: 100_000,
      binding: "p50",
      noCaseChosen: true,
      caseBelowRangeUsd: null,
      caseMoved: null,
    });
  });

  it("entre p25 y p50: el techo es lo que pide y el piso el menor entre p25 y 90 %", () => {
    const result = leverage({ askingUsd: 95_000 });
    if (result.status !== "computed") throw new Error(result.status);
    // 95.000 × 0,9 = 85.500 < p25.
    expect(result.range).toEqual({
      lowUsd: 85_500,
      highUsd: 95_000,
      askingBelowP25: false,
    });
    expect(result.walkAway.binding).toBe("asking");
  });

  it("pide en el p25 o debajo: del 90 % al 100 % del precio, marcado", () => {
    const result = leverage({ askingUsd: 80_000 });
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.range).toEqual({
      lowUsd: 72_000,
      highUsd: 80_000,
      askingBelowP25: true,
    });
    const atP25 = leverage({ askingUsd: 90_000 });
    if (atP25.status !== "computed") throw new Error(atP25.status);
    expect(atP25.range.askingBelowP25).toBe(true);
  });

  it("el rango nunca se invierte", () => {
    for (const asking of [10_000, 72_000, 90_000, 99_999, 100_000, 400_000]) {
      const result = leverage({ askingUsd: asking });
      if (result.status !== "computed") throw new Error(result.status);
      expect(result.range.lowUsd).toBeLessThanOrEqual(result.range.highUsd);
      expect(result.range.highUsd).toBeLessThanOrEqual(asking);
      expect(result.walkAway.usd).toBeLessThanOrEqual(result.range.highUsd);
    }
  });

  it("un caso elegido más bajo fija la retirada", () => {
    const result = leverage({ chosenCase: frozen(95_000) });
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.walkAway).toMatchObject({
      usd: 95_000,
      binding: "case",
      noCaseChosen: false,
      caseBelowRangeUsd: null,
    });
  });

  it("un caso más alto que el p50 no sube la retirada", () => {
    const result = leverage({ chosenCase: frozen(150_000) });
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.walkAway).toMatchObject({ usd: 100_000, binding: "p50" });
  });

  it("un caso debajo del rango se marca con la diferencia y no mueve el rango", () => {
    const result = leverage({ chosenCase: frozen(60_000) });
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.range.lowUsd).toBe(90_000);
    expect(result.walkAway).toMatchObject({
      usd: 60_000,
      binding: "case",
      caseBelowRangeUsd: 30_000,
    });
  });

  it("el caso se lee congelado; si sus entradas cambiaron, trae la cifra de hoy", () => {
    const moved = leverage({
      chosenCase: frozen(95_000),
      currentCase: {
        dealCase: "livein",
        inputHash: "b".repeat(64),
        maxPurchaseUsd: 97_000,
      },
    });
    if (moved.status !== "computed") throw new Error(moved.status);
    expect(moved.walkAway.usd).toBe(95_000);
    expect(moved.walkAway.caseMoved).toEqual({ maxPurchaseUsd: 97_000 });

    const gone = leverage({
      chosenCase: frozen(95_000),
      currentCase: {
        dealCase: "livein",
        inputHash: null,
        maxPurchaseUsd: null,
      },
    });
    if (gone.status !== "computed") throw new Error(gone.status);
    expect(gone.walkAway.caseMoved).toEqual({ maxPurchaseUsd: null });

    const same = leverage({
      chosenCase: frozen(95_000),
      currentCase: {
        dealCase: "livein",
        inputHash: "a".repeat(64),
        maxPurchaseUsd: 95_000,
      },
    });
    if (same.status !== "computed") throw new Error(same.status);
    expect(same.walkAway.caseMoved).toBeNull();
  });

  it("sin precio o sin banda no hay rango, pero las palancas siguen", () => {
    const result = leverage({ askingUsd: null, band: null, percentile: null });
    expect(result).toMatchObject({
      status: "unavailable",
      gaps: ["no_price", "comparable_band_unavailable"],
    });
    expect(result.levers).toMatchObject({
      daysListed: 30,
      priceCuts: 1,
      priceCutTotal: "0.0769",
      relists: 1,
      duplicateSpread: "0.05",
      percentile: null,
    });
    expect(leverage({ askingUsd: 0 })).toMatchObject({ gaps: ["no_price"] });
  });

  it("sin historial las palancas son null, nunca cero", () => {
    const result = leverage({ history: null, staleness: null });
    expect(result.levers).toEqual({
      daysListed: null,
      stale: null,
      priceCuts: null,
      priceCutTotal: null,
      relists: null,
      duplicateSpread: null,
      activeListings: null,
      percentile: 88,
    });
  });
});
