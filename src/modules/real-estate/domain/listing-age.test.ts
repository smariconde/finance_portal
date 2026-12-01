import { describe, expect, it } from "vitest";

import { daysListedRange, listingAges, type AgedListing } from "./listing-age";

// Días de barrido a las 10:00 de Buenos Aires (13:00 UTC).
const DAY1 = "2026-11-27T13:00:00.000Z";
const DAY2 = "2026-11-28T13:00:00.000Z";
const DAY3 = "2026-11-30T13:00:00.000Z";
const START_DAY1 = "2026-11-27T03:00:00.000Z";
const START_DAY2 = "2026-11-28T03:00:00.000Z";

const listing = (
  key: string,
  firstSeenAt: string,
  portalSequence: number | null,
): AgedListing => ({ key, source: "remax-ar", firstSeenAt, portalSequence });

describe("listing-age-1.0.0", () => {
  it("un aviso viejo encontrado tarde toma la cota de uno más nuevo visto antes, sin cota inferior", () => {
    const ages = listingAges({
      listings: [
        listing("top", DAY1, 701_832),
        // Visto recién el día 3 en una página profunda: su número es viejo.
        listing("deep", DAY3, 124_894),
      ],
    });
    expect(ages.get("deep")).toEqual({
      version: "listing-age-1.0.0",
      createdOnOrBefore: DAY1,
      createdAfter: null,
      basis: "sequence",
    });
    expect(ages.get("top")?.createdAfter).toBeNull();
  });

  it("un número mayor que todo lo visto el día anterior se dio de alta después de ese día", () => {
    const ages = listingAges({
      listings: [
        listing("a", DAY1, 701_832),
        listing("b", DAY2, 702_500),
        listing("new", DAY3, 705_061),
      ],
    });
    expect(ages.get("new")).toMatchObject({
      createdOnOrBefore: DAY3,
      createdAfter: START_DAY2,
      basis: "own_first_seen",
    });
    expect(ages.get("b")).toMatchObject({
      createdOnOrBefore: DAY2,
      createdAfter: START_DAY1,
    });
    expect(
      daysListedRange(ages.get("new")!, "2026-12-01T13:00:00.000Z"),
    ).toEqual({
      atLeast: 1,
      atMost: 4,
    });
  });

  it("sin número sólo vale su primer avistaje; las anclas declaradas acercan la cota", () => {
    const ages = listingAges({
      listings: [
        listing("detail-only", DAY2, null),
        listing("old", DAY1, 21_319),
      ],
      anchors: [
        {
          source: "remax-ar",
          at: "2024-06-01T00:00:00.000Z",
          maxSequence: 300_000,
          evidence: "https://web.archive.org/…",
        },
        // Un ancla de otro portal no cuenta.
        {
          source: "zonaprop",
          at: "2020-01-01T00:00:00.000Z",
          maxSequence: 900_000,
          evidence: "x",
        },
      ],
    });
    expect(ages.get("detail-only")).toMatchObject({
      createdOnOrBefore: DAY2,
      createdAfter: null,
      basis: "own_first_seen",
    });
    expect(ages.get("old")).toMatchObject({
      createdOnOrBefore: "2024-06-01T00:00:00.000Z",
      createdAfter: null,
      basis: "sequence",
    });
  });

  it("los portales no se mezclan", () => {
    const ages = listingAges({
      listings: [
        listing("remax", DAY3, 10),
        {
          key: "zp",
          source: "zonaprop",
          firstSeenAt: DAY1,
          portalSequence: 99,
        },
      ],
    });
    expect(ages.get("remax")?.createdOnOrBefore).toBe(DAY3);
  });
});
