import { describe, expect, it } from "vitest";

import type { LocationReading } from "../domain/listing-location";
import type { LocationPrecision } from "../domain/location-precision";
import type {
  RankedOpportunity,
  UnrankedOpportunity,
} from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import { readListingMap } from "./listing-map";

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

const ranked = (key: string, percentile: number): RankedOpportunity =>
  ({
    status: "ranked",
    key,
    propertyType: "house",
    barrio: "Alberdi",
    priceUsd: 100_000,
    percentile,
    zone: percentile < 25 ? "below_p25" : "p50_p75",
  }) as unknown as RankedOpportunity;

const unranked = (key: string): UnrankedOpportunity =>
  ({
    status: "unranked",
    key,
    propertyType: "land",
    barrio: null,
    priceUsd: null,
  }) as unknown as UnrankedOpportunity;

describe("listing-map-1.0.0", () => {
  it("dibuja una casa con la ubicación más precisa de sus avisos", () => {
    const map = readListingMap({
      opportunities: [ranked("remax.a", 12)],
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
        zone: "below_p25",
        percentile: 12,
        stage: "visited",
      },
    ]);
    expect(map.bounds).toEqual([-64.21, -31.41, -64.21, -31.41]);
  });

  it("dibuja una cuadra como cuadra y un aviso sin banda sin zona", () => {
    const map = readListingMap({
      opportunities: [ranked("remax.a", 60), unranked("remax.c")],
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
      map.points.map((point) => [point.key, point.drawn, point.zone]),
    ).toEqual([
      ["remax.a", "block", "p50_p75"],
      ["remax.c", "block", null],
    ]);
    expect(map.points[0].address).toBeNull();
    expect(map.bounds).toEqual([-64.2, -31.4, -64.1, -31.3]);
  });

  it("no inventa puntos: cuenta lo que sólo tiene barrio, nada o no se leyó", () => {
    const map = readListingMap({
      opportunities: [
        ranked("remax.a", 10),
        ranked("remax.b", 10),
        ranked("remax.c", 10),
      ],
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
