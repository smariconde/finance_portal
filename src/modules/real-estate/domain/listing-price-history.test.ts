import { describe, expect, it } from "vitest";

import { parseListingCapture } from "./listing-capture";
import {
  factsOf,
  listingContentHash,
  type ListingRevision,
} from "./listing-revisions";
import { PRICE_CUTS_TWICE } from "../infrastructure/synthetic-listings";
import {
  staleness,
  unitHistory,
  type UnitHistory,
  type UnitMember,
} from "./listing-price-history";

const base = parseListingCapture(PRICE_CUTS_TWICE.captures[0]);
if (!base.ok) throw new Error("fixture");
const FACTS = factsOf(base.capture);

function revision(
  number: number,
  observedAt: string,
  price: { amount: string | null; currency: "USD" | "ARS" | null },
  status: "active" | "removed" = "active",
): ListingRevision {
  const facts = {
    ...FACTS,
    priceAmount: price.amount,
    priceCurrency: price.currency,
    priceStatus:
      price.amount === null ? ("on_request" as const) : ("published" as const),
  };
  return {
    revision: number,
    observedAt,
    pageKind: "listing_detail",
    parseBasis: "embedded_state",
    status,
    removalEvidence: status === "removed" ? "portal_finished" : null,
    detailSeen: true,
    facts,
    contentHash: listingContentHash(facts),
  };
}

function member(revisions: ListingRevision[], key = "remax-ar.a"): UnitMember {
  return {
    key,
    source: "remax-ar",
    firstSeenAt: revisions[0].observedAt,
    lastSeenAt: revisions.at(-1)!.observedAt,
    revisions,
  };
}

const NOW = "2026-11-30T12:00:00.000Z";
const START = "2026-09-01T00:00:00.000Z";

describe("listing-price-history-1.3.0", () => {
  it("un cambio de moneda no es una baja y la acumulada se mide en la moneda actual", () => {
    const history = unitHistory({
      members: [
        member([
          revision(1, "2026-10-01T00:00:00.000Z", {
            amount: "150000000",
            currency: "ARS",
          }),
          revision(2, "2026-10-10T00:00:00.000Z", {
            amount: "120000",
            currency: "USD",
          }),
          revision(3, "2026-11-25T00:00:00.000Z", {
            amount: "110000",
            currency: "USD",
          }),
        ]),
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history.priceCutCount).toBe(1);
    expect(history.lastPriceCut).toMatchObject({
      from: { amount: "120000", currency: "USD" },
      to: { amount: "110000", currency: "USD" },
      at: "2026-11-25T00:00:00.000Z",
    });
    expect(Number(history.lastPriceCut?.fraction)).toBeCloseTo(10 / 120, 12);
    expect(history.initialPrice).toEqual({ amount: "120000", currency: "USD" });
    expect(Number(history.priceCutTotal)).toBeCloseTo(1 - 110 / 120, 12);
    expect(history.seenSinceCoverageStart).toBe(false);
  });

  it("«consultar precio» no corta la cadena ni cuenta como baja", () => {
    const history = unitHistory({
      members: [
        member([
          revision(1, "2026-10-01T00:00:00.000Z", {
            amount: "100000",
            currency: "USD",
          }),
          revision(2, "2026-10-05T00:00:00.000Z", {
            amount: null,
            currency: null,
          }),
          revision(3, "2026-11-25T00:00:00.000Z", {
            amount: "100000",
            currency: "USD",
          }),
        ]),
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history.priceCutCount).toBe(0);
    expect(history.priceCutTotal).toBe("0");
    expect(history.lastPriceChangeAt).toBeNull();
  });

  it("sin precio publicado no hay acumulada: es null con su motivo, nunca cero", () => {
    const history = unitHistory({
      members: [
        member([
          revision(1, "2026-11-25T00:00:00.000Z", {
            amount: null,
            currency: null,
          }),
        ]),
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history.currentPrice).toBeNull();
    expect(history.priceCutTotal).toBeNull();
    expect(history.priceCutTotalGap).toBe("no_price");
  });

  it("una suba es un cambio, no una baja, y la acumulada queda negativa", () => {
    const history = unitHistory({
      members: [
        member([
          revision(1, "2026-11-01T00:00:00.000Z", {
            amount: "100000",
            currency: "USD",
          }),
          revision(2, "2026-11-25T00:00:00.000Z", {
            amount: "105000",
            currency: "USD",
          }),
        ]),
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history.priceCutCount).toBe(0);
    expect(history.priceCutTotal).toBe("-0.05");
    expect(history.lastPriceChangeAt).toBe("2026-11-25T00:00:00.000Z");
    expect(history.lastPriceCut).toBeNull();
  });

  it("un retoque de menos de 1 % es un cambio, no una baja; 1 % justo sí lo es", () => {
    const withPrices = (from: string, to: string) =>
      unitHistory({
        members: [
          member([
            revision(1, "2026-11-01T00:00:00.000Z", {
              amount: from,
              currency: "USD",
            }),
            revision(2, "2026-11-25T00:00:00.000Z", {
              amount: to,
              currency: "USD",
            }),
          ]),
        ],
        now: NOW,
        coverageStart: START,
      });
    const symbolic = withPrices("90000", "89999");
    expect(symbolic.priceCutCount).toBe(0);
    expect(symbolic.lastPriceCut).toBeNull();
    expect(symbolic.lastPriceChangeAt).toBe("2026-11-25T00:00:00.000Z");
    const edge = withPrices("100000", "99000");
    expect(edge.priceCutCount).toBe(1);
    expect(edge.lastPriceCut?.fraction).toBe("0.01");
  });

  it("una casa dada de baja cuenta los días hasta la baja", () => {
    const history = unitHistory({
      members: [
        member([
          revision(1, "2026-10-01T00:00:00.000Z", {
            amount: "100000",
            currency: "USD",
          }),
          revision(
            2,
            "2026-10-21T00:00:00.000Z",
            { amount: "100000", currency: "USD" },
            "removed",
          ),
        ]),
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history.removed).toBe(true);
    expect(history.daysListed).toBe(20);
    expect(history.notSeenSince).toBeNull();
    expect(history.currentPrice).toEqual({ amount: "100000", currency: "USD" });
  });

  it("estancado: arriba del p75 de su tipo y sin cambio, con 30 unidades y 60 días", () => {
    const units: UnitHistory[] = Array.from({ length: 40 }, (_, index) =>
      unitHistory({
        members: [
          member(
            [
              revision(
                1,
                new Date(
                  Date.parse(NOW) - (index + 1) * 86_400_000 - 1000,
                ).toISOString(),
                { amount: "100000", currency: "USD" },
              ),
            ],
            `k${index}`,
          ),
        ],
        now: NOW,
        coverageStart: START,
      }),
    );
    const read = staleness({ units, now: NOW, coverageStart: START });
    expect(read(units[39])).toEqual({ stale: true, p75Days: 30, n: 40 });
    expect(read(units[0])).toMatchObject({ stale: false });
    expect(
      staleness({ units: units.slice(0, 10), now: NOW, coverageStart: START })(
        units[0],
      ),
    ).toEqual({ stale: null, reason: "segment_too_small", n: 10 });
    expect(
      staleness({ units, now: NOW, coverageStart: "2026-11-01T00:00:00.000Z" })(
        units[0],
      ),
    ).toEqual({ stale: null, reason: "coverage_too_short", n: 40 });
  });

  it("una unidad sin avisos es un error, no una unidad vacía", () => {
    expect(() =>
      unitHistory({ members: [], now: NOW, coverageStart: START }),
    ).toThrow("unit_without_listings");
  });
});

describe("listing-price-history-1.2.0", () => {
  const price = { amount: "100000", currency: "USD" as const };

  it("cuenta los días desde el alta del aviso más viejo de la unidad, con su cota inferior", () => {
    const history = unitHistory({
      members: [
        {
          ...member([revision(1, "2026-11-27T13:00:00.000Z", price)]),
          age: {
            version: "listing-age-1.0.0",
            createdOnOrBefore: "2026-11-25T13:00:00.000Z",
            createdAfter: "2026-11-24T03:00:00.000Z",
            basis: "sequence",
          },
        },
        {
          ...member(
            [revision(1, "2026-11-28T13:00:00.000Z", price)],
            "remax-ar.b",
          ),
          age: {
            version: "listing-age-1.0.0",
            createdOnOrBefore: "2026-11-28T13:00:00.000Z",
            createdAfter: "2026-11-27T03:00:00.000Z",
            basis: "own_first_seen",
          },
        },
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history).toMatchObject({
      version: "listing-price-history-1.3.0",
      firstSeenAt: "2026-11-27T13:00:00.000Z",
      listedSince: "2026-11-25T13:00:00.000Z",
      listedAfter: "2026-11-24T03:00:00.000Z",
      daysListed: 4,
      daysListedAtMost: 7,
    });
  });

  it("si un aviso de la unidad no tiene cota inferior, la unidad tampoco; sin edad, el primer avistaje", () => {
    const history = unitHistory({
      members: [
        member([revision(1, "2026-11-20T12:00:00.000Z", price)]),
        {
          ...member(
            [revision(1, "2026-11-28T13:00:00.000Z", price)],
            "remax-ar.b",
          ),
          age: {
            version: "listing-age-1.0.0",
            createdOnOrBefore: "2026-11-28T13:00:00.000Z",
            createdAfter: "2026-11-27T03:00:00.000Z",
            basis: "own_first_seen",
          },
        },
      ],
      now: NOW,
      coverageStart: START,
    });
    expect(history).toMatchObject({
      listedSince: "2026-11-20T12:00:00.000Z",
      listedAfter: null,
      daysListed: 10,
      daysListedAtMost: null,
    });
  });
});
