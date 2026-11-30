import { describe, expect, it } from "vitest";

import {
  compareListings,
  type DedupListing,
  findListingMatches,
  metersBetween,
  stockPhotos,
  verdictOf,
} from "./listing-dedup";

const PHOTOS = [
  "0f3c5a9182e4d7b6",
  "a1b2c3d4e5f60718",
  "13579bdf2468ace0",
  "f0e1d2c3b4a59687",
  "5a5a3c3c0f0f6969",
];

function flip(hash: string, bits: number): string {
  let value = BigInt(`0x${hash}`);
  for (let bit = 0; bit < bits; bit += 1) value ^= BigInt(1) << BigInt(bit * 7);
  return value.toString(16).padStart(16, "0");
}

function listing(overrides: Partial<DedupListing> = {}): DedupListing {
  return {
    key: "remax-ar.a",
    source: "remax-ar",
    agency: "REMAX Uno",
    operation: "sale",
    propertyType: "house",
    priceAmount: "120000",
    priceCurrency: "USD",
    coveredAreaM2: "120",
    landAreaM2: "250",
    rooms: 4,
    bedrooms: 3,
    latitude: "-31.4000000",
    longitude: "-64.1800000",
    descriptionSimhash: null,
    photoDhashes: PHOTOS,
    ...overrides,
  };
}

describe("listing-dedup-1.0.0", () => {
  it("afirma la misma casa con las mismas fotos y la misma superficie", () => {
    const outcome = compareListings(
      listing(),
      listing({
        key: "remax-ar.b",
        agency: "REMAX Dos",
        priceAmount: "125000",
        photoDhashes: PHOTOS.map((hash) => flip(hash, 3)),
      }),
    );
    expect(outcome).toMatchObject({ kind: "scored" });
    if (outcome.kind !== "scored") return;
    expect(outcome.evidence.photosInCommon).toBe(2);
    expect(outcome.evidence.samePrice).toBe(false);
    expect(outcome.score).toBe(1);
    expect(verdictOf(outcome.score, 2)).toBe("affirmed");
  });

  it("veta una superficie distinta aunque las fotos coincidan", () => {
    expect(
      compareListings(listing(), listing({ key: "b", coveredAreaM2: "140" })),
    ).toEqual({ kind: "veto", veto: "surface_differs" });
    expect(
      compareListings(listing(), listing({ key: "b", landAreaM2: "300" })),
    ).toEqual({ kind: "veto", veto: "surface_differs" });
    // ±5 % coincide
    expect(
      compareListings(listing(), listing({ key: "b", coveredAreaM2: "125" })),
    ).toMatchObject({ kind: "scored" });
  });

  it("veta ambientes, dormitorios y pines lejanos", () => {
    expect(compareListings(listing(), listing({ key: "b", rooms: 5 }))).toEqual(
      { kind: "veto", veto: "rooms_differ" },
    );
    expect(
      compareListings(listing(), listing({ key: "b", bedrooms: 2 })),
    ).toEqual({ kind: "veto", veto: "bedrooms_differ" });
    expect(
      compareListings(
        listing(),
        listing({ key: "b", latitude: "-31.4200000" }),
      ),
    ).toEqual({ kind: "veto", veto: "pins_far_apart" });
  });

  it("un dato que falta no veta", () => {
    const outcome = compareListings(
      listing({ coveredAreaM2: null, rooms: null }),
      listing({ key: "b", landAreaM2: null, latitude: null, longitude: null }),
    );
    expect(outcome).toMatchObject({ kind: "scored" });
  });

  it("sin fotos no afirma: a lo sumo es candidato", () => {
    const outcome = compareListings(
      listing({ photoDhashes: [] }),
      listing({ key: "b", photoDhashes: [] }),
    );
    if (outcome.kind !== "scored") throw new Error("vetoed");
    expect(outcome.evidence).toMatchObject({
      photosInCommon: 0,
      surfaceMatch: true,
      samePrice: true,
      roomsMatch: true,
      pinDistanceM: 0,
    });
    expect(outcome.score).toBe(0.45);
    expect(verdictOf(outcome.score, 0)).toBe("candidate");
  });

  it("una sola foto en común con superficie es candidato", () => {
    const outcome = compareListings(
      listing({
        priceAmount: "1",
        latitude: null,
        longitude: null,
        rooms: null,
        bedrooms: null,
      }),
      listing({
        key: "b",
        priceAmount: "2",
        photoDhashes: [PHOTOS[0], "ffff0000ffff0000"],
      }),
    );
    if (outcome.kind !== "scored") throw new Error("vetoed");
    expect(outcome.evidence.photosInCommon).toBe(1);
    expect(outcome.score).toBe(0.5);
    expect(verdictOf(outcome.score, 1)).toBe("candidate");
  });

  it("la descripción en común suma", () => {
    const outcome = compareListings(
      listing({
        photoDhashes: [],
        descriptionSimhash: "0123456789abcdef",
        priceAmount: "1",
      }),
      listing({
        key: "b",
        photoDhashes: [],
        descriptionSimhash: flip("0123456789abcdef", 4),
        priceAmount: "2",
      }),
    );
    if (outcome.kind !== "scored") throw new Error("vetoed");
    expect(outcome.evidence.descriptionMatch).toBe(true);
  });

  it("distinto tipo u operación nunca se comparan", () => {
    expect(
      findListingMatches([
        listing(),
        listing({ key: "b", propertyType: "ph" }),
        listing({ key: "c", operation: "rent" }),
      ]),
    ).toEqual([]);
  });

  it("descarta una foto que aparece en cuatro avisos o más", () => {
    const shared = PHOTOS[0];
    const many = ["a", "b", "c", "d"].map((key, index) =>
      listing({
        key,
        coveredAreaM2: String(100 + index * 20),
        photoDhashes: [shared],
      }),
    );
    expect(stockPhotos(many).has(shared)).toBe(true);
    expect(stockPhotos(many.slice(0, 3)).has(shared)).toBe(false);
  });

  it("encuentra los pares con su veredicto y claves ordenadas", () => {
    const matches = findListingMatches([
      listing({ key: "remax-ar.z" }),
      listing({ key: "remax-ar.b", photoDhashes: PHOTOS.slice(0, 3) }),
      listing({ key: "remax-ar.x", coveredAreaM2: "300", photoDhashes: [] }),
    ]);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      a: "remax-ar.b",
      b: "remax-ar.z",
      verdict: "affirmed",
    });
  });

  it("mide metros entre dos pines", () => {
    const m = metersBetween(-31.4, -64.18, -31.401, -64.18);
    expect(m).toBeGreaterThan(110);
    expect(m).toBeLessThan(112);
  });
});
