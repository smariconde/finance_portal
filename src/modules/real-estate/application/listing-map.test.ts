import { describe, expect, it } from "vitest";

import type { BestUse } from "../domain/best-use";
import type { LocationReading } from "../domain/listing-location";
import type { LocationPrecision } from "../domain/location-precision";
import type {
  RankedOpportunity,
  UnrankedOpportunity,
} from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import { readListingMap } from "./listing-map";
import { TRUSTED } from "../domain/listing-quality";

/** Sólo lo que el mapa lee de una lectura de ubicación. */
function reading(
  precision: LocationPrecision,
  point: { latitude: number; longitude: number } | null,
): LocationReading {
  return { precision, point } as unknown as LocationReading;
}

function market(
  units: Record<string, readonly string[]>,
  addresses: Record<string, string>,
): ListingMarketReading {
  const unitOf = new Map<string, string>();
  for (const [unit, members] of Object.entries(units))
    for (const member of members) unitOf.set(member, unit);
  return {
    units: { unitOf, members: new Map(Object.entries(units)) },
    listings: new Map(
      Object.entries(addresses).map(([key, address]) => [
        key,
        { revisions: [{ facts: { addressDeclared: address } }] },
      ]),
    ),
  } as unknown as ListingMarketReading;
}

/** Un mejor uso que pasa, o ninguno. */
const PASSES = {
  best: { stress: { passes: true, requiredDrop: 0 } },
} as unknown as BestUse;

const ranked = (
  key: string,
  bestUse: BestUse | null = null,
): RankedOpportunity =>
  ({
    status: "ranked",
    key,
    propertyType: "house",
    barrio: "Alberdi",
    priceUsd: 100_000,
    bestUse,
    quality: TRUSTED,
  }) as unknown as RankedOpportunity;

const unranked = (key: string): UnrankedOpportunity =>
  ({
    status: "unranked",
    key,
    propertyType: "land",
    barrio: null,
    priceUsd: null,
    bestUse: null,
    quality: TRUSTED,
  }) as unknown as UnrankedOpportunity;

describe("listing-map-1.2.0", () => {
  it("dibuja una casa con la ubicación más precisa de sus avisos", () => {
    const map = readListingMap({
      opportunities: [ranked("remax.a", PASSES)],
      market: market(
        { "remax.a": ["remax.a", "remax.b"] },
        { "remax.a": "Duarte Quirós 1200" },
      ),
      locations: new Map([
        [
          "remax.a",
          reading("address_block", { latitude: -31.4, longitude: -64.2 }),
        ],
        [
          "remax.b",
          reading("portal_pin", { latitude: -31.41, longitude: -64.21 }),
        ],
      ]),
      stages: new Map([["remax.b", "visited"]]),
    });
    expect(map.points).toEqual([
      {
        key: "remax.a",
        latitude: -31.41,
        longitude: -64.21,
        precision: "portal_pin",
        drawn: "exact",
        propertyType: "house",
        address: "Duarte Quirós 1200",
        barrio: "Alberdi",
        priceUsd: 100_000,
        verdict: "passes",
        bestUse: PASSES,
        stage: "visited",
      },
    ]);
    expect(map.bounds).toEqual([-64.21, -31.41, -64.21, -31.41]);
  });

  it("dibuja una cuadra como cuadra y lleva el veredicto", () => {
    const map = readListingMap({
      opportunities: [ranked("remax.a", PASSES), unranked("remax.c")],
      market: market({}, {}),
      locations: new Map([
        [
          "remax.a",
          reading("portal_pin_shared", { latitude: -31.4, longitude: -64.2 }),
        ],
        [
          "remax.c",
          reading("address_block", { latitude: -31.3, longitude: -64.1 }),
        ],
      ]),
      stages: new Map(),
    });
    expect(
      map.points.map((point) => [point.key, point.drawn, point.verdict]),
    ).toEqual([
      ["remax.a", "block", "passes"],
      ["remax.c", "block", "none"],
    ]);
    expect(map.points[0].address).toBeNull();
    expect(map.bounds).toEqual([-64.2, -31.4, -64.1, -31.3]);
  });

  it("con muchos puntos, uno lejano no abre el mapa sobre el campo (`1.2.0`)", () => {
    const keys = Array.from({ length: 60 }, (_, index) => `remax.${index}`);
    const map = readListingMap({
      opportunities: keys.map((key) => ranked(key)),
      market: market({}, {}),
      locations: new Map(
        keys.map((key, index) => [
          key,
          reading("portal_pin", {
            latitude: index === 0 ? -32 : -31.4,
            longitude: -64.2,
          }),
        ]),
      ),
      stages: new Map(),
    });
    expect(map.points).toHaveLength(60);
    expect(map.bounds).toEqual([-64.2, -31.4, -64.2, -31.4]);
  });

  it("no inventa puntos: cuenta lo que sólo tiene barrio, nada o no se leyó", () => {
    const map = readListingMap({
      opportunities: [ranked("remax.a"), ranked("remax.b"), ranked("remax.c")],
      market: market({}, {}),
      locations: new Map([
        ["remax.a", reading("neighborhood_only", null)],
        ["remax.b", reading("unlocated", null)],
      ]),
      stages: new Map(),
    });
    expect(map.points).toEqual([]);
    expect(map.omitted).toEqual({
      neighborhood_only: 1,
      unlocated: 1,
      not_read: 1,
    });
    expect(map.bounds).toBeNull();
  });
});
