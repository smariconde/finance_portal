import { describe, expect, it } from "vitest";

import { parseListingCapture } from "../domain/listing-capture";
import { planListingRemoval } from "../domain/listing-revisions";
import { listingSlug } from "../domain/listing-view";
import { createInMemoryListingStore } from "../infrastructure/in-memory-listing-store";
import {
  PRICE_CUTS_TWICE,
  REPUBLICATION,
  SAME_HOUSE_THREE_AGENCIES,
  SHARED_PIN,
} from "../infrastructure/synthetic-listings";
import type { ListingMarket } from "./listing-store";
import {
  loadListingMarket,
  readListingMarket,
  unitPortalsOf,
  unitProposalOf,
} from "./listing-market";

const NOW = "2026-11-30T12:00:00.000Z";

async function storeWith(captures: readonly unknown[]) {
  const store = createInMemoryListingStore();
  for (const raw of captures) {
    const parsed = parseListingCapture(raw);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.rejection));
    await store.applyCapture(parsed.capture, parsed.capture.capturedAt);
  }
  return store;
}

describe("lectura del mercado (F13-05)", () => {
  it("reúne la misma casa de tres agencias en una unidad", async () => {
    const store = await storeWith(SAME_HOUSE_THREE_AGENCIES.captures);
    const reading = await loadListingMarket(store, NOW);
    expect(reading.units.members.size).toBe(1);
    const [unit, members] = [...reading.units.members][0];
    expect(members).toHaveLength(3);
    const history = reading.histories.get(unit)!;
    expect(history).toMatchObject({
      firstSeenAt: "2026-11-01T15:00:00.000Z",
      daysListed: 28,
      agencies: 3,
      activeListings: 3,
      relistCount: 0,
      priceCutCount: 0,
      currentPrice: { amount: "179000", currency: "USD" },
      initialPrice: { amount: "185000", currency: "USD" },
    });
    // (189.000 − 179.000) / 179.000
    expect(Number(history.duplicateSpread)).toBeCloseTo(10_000 / 179_000, 12);
    // Dos agencias con precios distintos no son una baja: es dispersión.
    expect(Number(history.priceCutTotal)).toBeCloseTo(1 - 179 / 185, 12);
  });

  it("no une casas distintas con el mismo pin", async () => {
    const store = await storeWith(SHARED_PIN.captures);
    const reading = await loadListingMarket(store, NOW);
    expect(reading.units.members.size).toBe(3);
    expect(reading.matches).toEqual([]);
  });

  it("cuenta dos bajas y la baja acumulada en la misma cadena", async () => {
    const store = await storeWith([
      ...PRICE_CUTS_TWICE.captures,
      PRICE_CUTS_TWICE.seenAgain,
    ]);
    const reading = await loadListingMarket(store, NOW);
    const history = [...reading.histories.values()][0];
    expect(history.priceCutCount).toBe(2);
    expect(Number(history.priceCutTotal)).toBeCloseTo(1 - 109 / 120, 12);
    expect(history.lastPriceChangeAt).toBe("2026-11-05T13:00:00.000Z");
    // Visto por última vez el 20: diez días después es «no visto desde», no una baja.
    expect(history.notSeenSince).toBe("2026-11-20T13:00:00.000Z");
    expect(history.removed).toBe(false);
    // Del 20/09 13:00 al 30/11 12:00: 70 días y 23 horas, días enteros.
    expect(history.daysListed).toBe(70);
  });

  it("une una republicación: días desde el primer aviso, una republicación y una baja", async () => {
    const store = await storeWith([
      REPUBLICATION.original,
      REPUBLICATION.relisted,
    ]);
    const market = await store.readMarket();
    // La baja del original, con la evidencia de la ficha.
    const original = market.listings.find(
      (listing) => listing.externalId === "SYN-RMX-2001",
    )!;
    const removal = planListingRemoval({
      existing: { ...original, latest: original.revisions.at(-1)! },
      evidence: "portal_finished",
      observedAt: REPUBLICATION.removedAt,
      pageKind: "listing_detail",
      parseBasis: "json_ld",
    });
    const withRemoval: ListingMarket = {
      ...market,
      listings: market.listings.map((listing) =>
        listing === original
          ? { ...listing, revisions: [...listing.revisions, removal] }
          : listing,
      ),
    };
    const reading = readListingMarket(withRemoval, NOW);
    expect(reading.units.members.size).toBe(1);
    const history = [...reading.histories.values()][0];
    expect(history).toMatchObject({
      firstSeenAt: "2026-10-01T14:00:00.000Z",
      daysListed: 59,
      relistCount: 1,
      priceCutCount: 1,
      activeListings: 1,
      removed: false,
      currentPrice: { amount: "112000", currency: "USD" },
      duplicateSpread: null,
      agencies: 1,
    });
    expect(Number(history.priceCutTotal)).toBeCloseTo(1 - 112 / 120, 12);
  });

  it("el owner descarta un vínculo afirmado y confirma otro", async () => {
    const store = await storeWith(SAME_HOUSE_THREE_AGENCIES.captures);
    const [remax, zonaprop, argenprop] = SAME_HOUSE_THREE_AGENCIES.captures;
    const ref = (c: Record<string, unknown>) => ({
      source: c.source as "remax-ar",
      externalId: c.externalId as string,
    });
    expect(
      await store.recordMatchDecision({
        a: ref(remax),
        b: ref(argenprop),
        decision: "dismissed",
        decidedAt: NOW,
      }),
    ).toBe("recorded");
    expect(
      await store.recordMatchDecision({
        a: ref(argenprop),
        b: ref(remax),
        decision: "dismissed",
        decidedAt: NOW,
      }),
    ).toBe("unchanged");
    expect(
      await store.recordMatchDecision({
        a: ref(zonaprop),
        b: ref(argenprop),
        decision: "dismissed",
        decidedAt: NOW,
      }),
    ).toBe("recorded");
    const reading = await loadListingMarket(store, NOW);
    const argenpropKey = listingSlug(
      "argenprop",
      argenprop.externalId as string,
    );
    expect(reading.units.unitOf.get(argenpropKey)).toBe(argenpropKey);
    expect(reading.units.members.size).toBe(2);
    expect(
      await store.recordMatchDecision({
        a: ref(remax),
        b: { source: "remax-ar", externalId: "NOPE" },
        decision: "confirmed",
        decidedAt: NOW,
      }),
    ).toBe("unknown_listing");
  });

  it("el aviso estancado espera 60 días de barrido", async () => {
    const store = await storeWith(SHARED_PIN.captures);
    const reading = await loadListingMarket(store, NOW);
    expect([...reading.staleness.values()][0]).toEqual({
      stale: null,
      reason: "coverage_too_short",
      n: 3,
    });
  });

  it("las huellas de fotos no crean revisiones y se guardan aparte", async () => {
    const [first] = PRICE_CUTS_TWICE.captures;
    const store = await storeWith([
      { ...first, photoDhashes: [] },
      { ...first, capturedAt: "2026-09-21T13:00:00.000Z" },
    ]);
    const market = await store.readMarket();
    expect(market.listings[0].revisions).toHaveLength(1);
    expect(market.listings[0].revisions[0].facts.photoDhashes).toEqual([]);
    expect(market.listings[0].photoDhashes).toEqual(first.photoDhashes);
  });
});

describe("avisos que no son una venta (F13-26)", () => {
  it("saca un aviso excluido de las unidades pero lo deja a la vista", async () => {
    const store = await storeWith(SAME_HOUSE_THREE_AGENCIES.captures);
    const [first] = SAME_HOUSE_THREE_AGENCIES.captures as unknown as readonly {
      source: "remax-ar";
      externalId: string;
    }[];
    const key = listingSlug(first.source, first.externalId);
    await store.recordExclusion({
      listing: { source: first.source, externalId: first.externalId },
      entry: {
        basis: "owner",
        decision: "exclude",
        decidedAt: NOW,
      },
    });
    const reading = await loadListingMarket(store, NOW);
    expect(reading.listings.has(key)).toBe(false);
    expect(reading.excluded.has(key)).toBe(true);
    expect(reading.exclusions.get(key)).toMatchObject({ status: "excluded" });
    const [members] = [...reading.units.members.values()];
    expect(members).toHaveLength(2);
    expect(members).not.toContain(key);
    // La cobertura del barrido sigue contando el aviso excluido.
    expect(reading.coverageStart).toBe("2026-11-01T15:00:00.000Z");
  });

  it("deja en el mercado lo que la regla propone y lo que el owner vuelve a incluir", async () => {
    const parsed = SAME_HOUSE_THREE_AGENCIES.captures.map((raw) => {
      const result = parseListingCapture(raw);
      if (!result.ok) throw new Error("synthetic capture rejected");
      return result.capture;
    });
    const store = createInMemoryListingStore();
    for (const capture of parsed)
      await store.applyCapture(
        {
          ...capture,
          saleObject: { reason: "partial_price", phrase: "cuotas_restantes" },
        },
        capture.capturedAt,
      );
    const [proposed, kept] = parsed;
    await store.recordExclusion({
      listing: kept,
      entry: { basis: "owner", decision: "include", decidedAt: NOW },
    });
    const reading = await loadListingMarket(store, NOW);
    expect(reading.excluded.size).toBe(0);
    expect(reading.listings.size).toBe(3);
    expect(
      reading.exclusions.get(listingSlug(proposed.source, proposed.externalId)),
    ).toMatchObject({
      status: "proposed",
      proposal: { phrase: "cuotas_restantes" },
    });
    expect(
      reading.exclusions.get(listingSlug(kept.source, kept.externalId)),
    ).toMatchObject({ status: "kept" });
  });
});

describe("propuesta por casa (F13-26)", () => {
  it("lee la propuesta de cualquier aviso de la unidad", async () => {
    const parsed = SAME_HOUSE_THREE_AGENCIES.captures.map((raw) => {
      const result = parseListingCapture(raw);
      if (!result.ok) throw new Error("synthetic capture rejected");
      return result.capture;
    });
    const store = createInMemoryListingStore();
    const [first, second] = parsed;
    for (const capture of parsed)
      await store.applyCapture(
        capture === second
          ? {
              ...capture,
              saleObject: {
                reason: "business_goodwill",
                phrase: "valor_llave",
              },
            }
          : capture,
        capture.capturedAt,
      );
    const reading = await loadListingMarket(store, NOW);
    expect(
      unitProposalOf(reading, listingSlug(first.source, first.externalId)),
    ).toMatchObject({ reason: "business_goodwill", phrase: "valor_llave" });
  });
});

describe("portales de una casa (F15-14)", () => {
  const key = "remax-ar.1";
  const other = "lavoz-clasificados.2";
  const readingOf = (
    statuses: Readonly<Record<string, "active" | "removed">>,
  ) =>
    ({
      units: {
        unitOf: new Map(Object.keys(statuses).map((item) => [item, "u"])),
        members: new Map([["u", Object.keys(statuses)]]),
      },
      listings: new Map(
        Object.entries(statuses).map(([item, status]) => [
          item,
          { source: item.split(".")[0], revisions: [{ status }] },
        ]),
      ),
    }) as unknown as Parameters<typeof unitPortalsOf>[0];

  it("nombra los dos portales, el del aviso primero y sin repetir", () => {
    const reading = readingOf({
      [other]: "active",
      [key]: "active",
      "remax-ar.3": "active",
    });
    expect(unitPortalsOf(reading, key)).toEqual([
      "remax-ar",
      "lavoz-clasificados",
    ]);
  });

  it("no guarda nada si es sólo el portal de la clave", () => {
    expect(unitPortalsOf(readingOf({ [key]: "active" }), key)).toBeUndefined();
  });

  it("un aviso dado de baja no cuenta", () => {
    expect(
      unitPortalsOf(readingOf({ [key]: "active", [other]: "removed" }), key),
    ).toBeUndefined();
    expect(
      unitPortalsOf(readingOf({ [key]: "removed", [other]: "active" }), key),
    ).toEqual(["lavoz-clasificados"]);
  });
});
