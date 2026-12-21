import type { AvmUnit, AvmUnitReading } from "./avm-comparable";
import type { BestUse } from "./best-use";
import type { Staleness, UnitHistory } from "./listing-price-history";
import type {
  CandidateSignals,
  OpportunityCandidate,
} from "./opportunity-ranking";

/** Candidatas de la lista para los tests de la lista y del MCP. */
export const NOW = "2026-11-30T12:00:00.000Z";
export const COVERAGE = "2026-11-01T00:00:00.000Z";

export function history(overrides: Partial<UnitHistory> = {}): UnitHistory {
  return {
    version: "listing-price-history-1.3.0",
    operation: "sale",
    propertyType: "apartment",
    firstSeenAt: COVERAGE,
    listedSince: COVERAGE,
    listedAfter: null,
    daysListed: 29,
    daysListedAtMost: null,
    seenSinceCoverageStart: true,
    removed: false,
    activeListings: 1,
    currentPrice: { amount: "100000", currency: "USD" },
    initialPrice: { amount: "100000", currency: "USD" },
    priceCutCount: 0,
    priceCutTotal: "0",
    priceCutTotalGap: null,
    lastPriceChangeAt: null,
    lastPriceCut: null,
    relistCount: 0,
    agencies: 1,
    duplicateSpread: null,
    lastSeenAt: NOW,
    notSeenSince: null,
    ...overrides,
  };
}

export function avmUnit(
  key: string,
  overrides: Partial<AvmUnit> = {},
): AvmUnit {
  return {
    key,
    propertyType: "apartment",
    usdPerM2: 1500,
    priceUsd: 90_000,
    areaM2: 60,
    landAreaM2: null,
    rooms: 2,
    bedrooms: 1,
    bathrooms: 1,
    parkingSpaces: null,
    ageYears: null,
    floor: null,
    amenities: [],
    condition: "unknown",
    legalFlags: [],
    detailSeen: true,
    barrio: "nueva-cordoba",
    landValue: null,
    month: "2026-11",
    latitude: null,
    longitude: null,
    ...overrides,
  };
}

export function reading(key: string, percentile: number): AvmUnitReading {
  return {
    key,
    bandPerM2: { p25: 1400, p50: 1600, p75: 1800 },
    bandTotal: { p25: 84_000, p50: 96_000, p75: 108_000 },
    percentile,
    barrioUnits: 10,
    barrioShrunk: true,
  };
}

export const UNDECIDED: Staleness = {
  stale: null,
  reason: "coverage_too_short",
  n: 10,
};

export function ranked(
  key: string,
  percentile: number,
  options: {
    unit?: Partial<AvmUnit>;
    history?: Partial<UnitHistory>;
    staleness?: Staleness;
    bestUse?: BestUse;
    signals?: CandidateSignals;
  } = {},
): OpportunityCandidate {
  return {
    key,
    unitKey: key,
    history: history(options.history),
    staleness: options.staleness ?? UNDECIDED,
    bestUse: options.bestUse,
    signals: options.signals,
    valuation: {
      status: "ranked",
      unit: avmUnit(key, options.unit),
      reading: reading(key, percentile),
    },
  };
}
