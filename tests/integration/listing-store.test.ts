import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import {
  PRICE_CUTS_TWICE,
  SAME_HOUSE_THREE_AGENCIES,
} from "@/modules/real-estate/infrastructure/synthetic-listings";
import { createInMemoryListingStore } from "@/modules/real-estate/infrastructure/in-memory-listing-store";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const RECORDED_AT = "2026-11-27T21:00:00.000Z";

const captures = PRICE_CUTS_TWICE.captures.map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});
const { source, externalId } = captures[0];
const houses = SAME_HOUSE_THREE_AGENCIES.captures.map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});

async function cleanup() {
  const rows = await database
    .select({ listingId: schema.reListings.listingId })
    .from(schema.reListings)
    .where(
      inArray(schema.reListings.externalId, [
        externalId,
        ...houses.map((house) => house.externalId),
      ]),
    );
  const ids = rows.map((row) => row.listingId);
  if (ids.length === 0) return;
  await database
    .delete(schema.reListingMatchDecisions)
    .where(inArray(schema.reListingMatchDecisions.listingA, ids));
  await database
    .delete(schema.reListingMatchDecisions)
    .where(inArray(schema.reListingMatchDecisions.listingB, ids));
  await database
    .delete(schema.reListingPhotoFingerprints)
    .where(inArray(schema.reListingPhotoFingerprints.listingId, ids));
  await database
    .delete(schema.reListingRevisions)
    .where(inArray(schema.reListingRevisions.listingId, ids));
  await database
    .delete(schema.reListings)
    .where(inArray(schema.reListings.listingId, ids));
}

beforeAll(cleanup);
afterAll(async () => {
  await cleanup();
  await client.end();
});

/**
 * El store de avisos (`F13-02`) contra PostgreSQL hace exactamente lo que su
 * doble en memoria: la misma regla del dominio, ida y vuelta exacta de los
 * decimales y los conjuntos, y la idempotencia de un reenvío.
 */
describe("PostgreSQL listing store (ADR 0089)", () => {
  it("aplica la cadena como el doble y la relee igual", async () => {
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();

    const outcomes = [];
    const expected = [];
    for (const capture of captures) {
      outcomes.push(await store.applyCapture(capture, RECORDED_AT));
      expected.push(await memory.applyCapture(capture, RECORDED_AT));
    }
    expect(outcomes).toEqual(expected);

    const stored = await store.readListing(source, externalId);
    const reference = await memory.readListing(source, externalId);
    expect(stored).toEqual(reference);

    // Reenviar la última captura es `out_of_order` y no agrega revisiones.
    expect(await store.applyCapture(captures.at(-1)!, RECORDED_AT)).toBe(
      "out_of_order",
    );
    expect(
      (await store.readListing(source, externalId))?.revisions,
    ).toHaveLength(reference!.revisions.length);

    const recent = await store.listRecent(5);
    const mine = recent.find((listing) => listing.externalId === externalId);
    expect(mine?.latest).toEqual(reference!.revisions.at(-1));
  });

  it("dos envíos simultáneos del mismo aviso nuevo dejan una sola revisión 1", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const results = await Promise.all([
      store.applyCapture(captures[0], RECORDED_AT),
      store.applyCapture(captures[0], RECORDED_AT),
    ]);
    expect([...results].sort()).toEqual(["new_listing", "out_of_order"]);
    expect(
      (await store.readListing(source, externalId))?.revisions,
    ).toHaveLength(1);
  });

  it("guarda las huellas aparte, sólo cuando cambian, y las decisiones como el doble (F13-05)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    for (const house of houses) {
      await store.applyCapture(house, RECORDED_AT);
      await memory.applyCapture(house, RECORDED_AT);
    }
    // La misma captura un día después: ni revisión ni huella nueva.
    const again = {
      ...houses[0],
      capturedAt: "2026-11-05T15:00:00.000Z",
    };
    expect(await store.applyCapture(again, RECORDED_AT)).toBe("seen");
    // Otra foto: huella nueva, sin revisión del aviso.
    expect(
      await store.applyCapture(
        {
          ...again,
          capturedAt: "2026-11-06T15:00:00.000Z",
          photoDhashes: ["1111111111111111"],
        },
        RECORDED_AT,
      ),
    ).toBe("seen");

    const [listing] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [houses[0].externalId]));
    const prints = await database
      .select()
      .from(schema.reListingPhotoFingerprints)
      .where(
        inArray(schema.reListingPhotoFingerprints.listingId, [
          listing.listingId,
        ]),
      );
    expect(prints.map((row) => row.revision).sort()).toEqual([1, 2]);

    const ref = (index: number) => ({
      source: houses[index].source,
      externalId: houses[index].externalId,
    });
    for (const target of [store, memory]) {
      expect(
        await target.recordMatchDecision({
          a: ref(2),
          b: ref(0),
          decision: "dismissed",
          decidedAt: RECORDED_AT,
        }),
      ).toBe("recorded");
      expect(
        await target.recordMatchDecision({
          a: ref(0),
          b: ref(2),
          decision: "dismissed",
          decidedAt: RECORDED_AT,
        }),
      ).toBe("unchanged");
    }

    const market = await store.readMarket();
    const mine = market.listings.filter((entry) =>
      houses.some((house) => house.externalId === entry.externalId),
    );
    expect(mine).toHaveLength(3);
    expect(
      mine.find((entry) => entry.externalId === houses[0].externalId)
        ?.photoDhashes,
    ).toEqual(["1111111111111111"]);
    expect(
      mine.every((entry) =>
        entry.revisions.every(
          (revision) => revision.facts.photoDhashes.length === 0,
        ),
      ),
    ).toBe(true);
    const decisions = market.decisions.filter((decision) =>
      houses.some((house) => house.externalId === decision.a.externalId),
    );
    expect(decisions).toHaveLength(1);
    expect(decisions[0].decision).toBe("dismissed");
  });

  it("guarda el número de alta una vez, fuera de las revisiones, como el doble (F13-16)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const [card, ...rest] = houses;
    // Primero una ficha, que no trae número.
    for (const target of [store, memory]) {
      await target.applyCapture({ ...card, portalSequence: null }, RECORDED_AT);
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2026-11-05T15:00:00.000Z",
          portalSequence: 701_832,
        },
        RECORDED_AT,
      );
      // Uno distinto después no lo reescribe.
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2026-11-06T15:00:00.000Z",
          portalSequence: 999_999,
        },
        RECORDED_AT,
      );
      for (const house of rest) await target.applyCapture(house, RECORDED_AT);
    }
    const read = async (target: typeof store) =>
      (await target.readMarket()).listings
        .filter((entry) =>
          houses.some((house) => house.externalId === entry.externalId),
        )
        .map((entry) => [entry.externalId, entry.portalSequence])
        .sort();
    expect(await read(store)).toEqual(await read(memory));
    expect(
      (await read(store)).find(([id]) => id === card.externalId)?.[1],
    ).toBe(701_832);
    const [row] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [card.externalId]));
    const revisions = await database
      .select()
      .from(schema.reListingRevisions)
      .where(inArray(schema.reListingRevisions.listingId, [row.listingId]));
    // El número no es un hecho: ninguna captura con número abrió revisión.
    expect(revisions).toHaveLength(1);
  });
});
