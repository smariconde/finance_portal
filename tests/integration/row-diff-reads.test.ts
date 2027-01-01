import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import {
  PRICE_CUTS_TWICE,
  SAME_HOUSE_THREE_AGENCIES,
} from "@/modules/real-estate/infrastructure/synthetic-listings";
import { readDataVersions } from "@/server/db/postgres-data-versions";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import { createPostgresLocationStore } from "@/server/db/postgres-location-store";
import { createPostgresRowCheckpointStore } from "@/server/db/postgres-row-checkpoint-store";
import * as schema from "@/server/db/schema";
import { createCachedRowTables } from "@/server/read-cache/cached-row-tables";
import { createRealEstateRowReads } from "@/server/read-cache/real-estate-row-reads";
import { createVersionedReadCache } from "@/server/read-cache/versioned-read-cache";

/**
 * `F15-29` (ADR 0090, sección 14) contra PostgreSQL: la lectura por huella da
 * exactamente lo que la entera tras cualquier escritura —una fila nueva, una
 * editada o una borrada— y una instancia nueva, desde la copia guardada, también.
 */
const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 1,
  prepare: false,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const RECORDED_AT = "2027-01-01T12:00:00.000Z";

const captures = [
  ...PRICE_CUTS_TWICE.captures,
  ...SAME_HOUSE_THREE_AGENCIES.captures,
].map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});
const externalIds = [...new Set(captures.map((capture) => capture.externalId))];

const store = createPostgresListingStore(database);
const locations = createPostgresLocationStore(database);
const checkpoints = createPostgresRowCheckpointStore(database);
const errors: unknown[] = [];

function instance() {
  const rows = createCachedRowTables({
    cache: createVersionedReadCache({
      maxBytes: 64 * 1024 * 1024,
      readVersions: (tables) => readDataVersions(database as never, tables),
      measure: async (load) => ({ value: await load(), bytes: 1 }),
    }),
    checkpoints,
    onCheckpointError: (error) => errors.push(error),
  });
  return { rows, reads: createRealEstateRowReads(database, rows) };
}

const idsOf = async () =>
  (
    await database
      .select({ id: schema.reListings.listingId })
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, externalIds))
  ).map((row) => row.id);

async function remove(ids: readonly string[]) {
  if (ids.length === 0) return;
  for (const table of [
    schema.reListingPhotoFingerprints,
    schema.reListingExclusions,
    schema.reListingRevisions,
    schema.reListings,
  ])
    await database.delete(table).where(inArray(table.listingId, [...ids]));
}

async function expectSame(reads: ReturnType<typeof instance>["reads"]) {
  expect(await reads.listings.readMarket()).toEqual(await store.readMarket());
  expect(await reads.locations.readState()).toEqual(
    await locations.readState(),
  );
  expect(await reads.locations.listListingLocations()).toEqual(
    await locations.listListingLocations(),
  );
  expect(await reads.locations.listLandValueLookups()).toEqual(
    await locations.listLandValueLookups(),
  );
}

beforeAll(async () => {
  await remove(await idsOf());
  await database.delete(schema.readCheckpoints);
});
afterAll(async () => {
  await remove(await idsOf());
  await database.delete(schema.readCheckpoints);
  await client.end();
});

describe("reads by row digest over PostgreSQL (F15-29)", () => {
  it("matches the whole read after inserts, edits and deletes", async () => {
    const { reads } = instance();
    await expectSame(reads);

    for (const capture of captures) {
      await store.applyCapture(capture, RECORDED_AT);
      await expectSame(reads);
    }

    // Una fila que se edita en el lugar: el barrido vuelve a ver el aviso.
    const [id] = await idsOf();
    await database
      .update(schema.reListings)
      .set({ lastSeenAt: new Date("2027-02-01T00:00:00.000Z") })
      .where(eq(schema.reListings.listingId, id!));
    await expectSame(reads);

    // Una corrección a mano sobre una tabla que sólo crece también se ve.
    await database
      .update(schema.reListingRevisions)
      .set({ neighborhood: "corregido a mano" })
      .where(eq(schema.reListingRevisions.listingId, id!));
    await expectSame(reads);

    await remove([id!]);
    await expectSame(reads);
  });

  it("rebuilds the same rows in a new instance from a stale checkpoint", async () => {
    for (const capture of captures)
      await store.applyCapture(capture, RECORDED_AT);
    const first = instance();
    await expectSame(first.reads);
    expect(await first.rows.saveCheckpoints()).toEqual(
      expect.arrayContaining([
        "listing-store.listings",
        "listing-store.revisions",
      ]),
    );

    const [id] = await idsOf();
    await database
      .update(schema.reListings)
      .set({ lastSeenAt: new Date("2027-03-01T00:00:00.000Z") })
      .where(eq(schema.reListings.listingId, id!));
    await expectSame(instance().reads);

    // Una copia rota no rompe la lectura: se baja todo.
    await database
      .update(schema.readCheckpoints)
      .set({ payloadBrotli: "rota" });
    await expectSame(instance().reads);
    expect(errors.length).toBeGreaterThan(0);
  });
});
