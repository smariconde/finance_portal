import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { listingCaptureSchema } from "@/modules/real-estate/domain/listing-capture";
import {
  LISTING_REVISION_VERSION,
  planListingCapture,
  type ListingRevision,
} from "@/modules/real-estate/domain/listing-revisions";
import {
  PRICE_CUTS_TWICE,
  SHARED_PIN,
  SUBDIVIDED_PARCEL,
} from "@/modules/real-estate/infrastructure/synthetic-listings";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  prepare: false,
});
const database = drizzle(client, { schema });
const listingIds: string[] = [];
const parcelIds: string[] = [];
const recordedAt = new Date("2026-11-27T12:00:00.000Z");

afterAll(async () => {
  if (listingIds.length) {
    await database
      .delete(schema.reListingRevisions)
      .where(inArray(schema.reListingRevisions.listingId, listingIds));
    await database
      .delete(schema.reListings)
      .where(inArray(schema.reListings.listingId, listingIds));
  }
  if (parcelIds.length) {
    await database
      .delete(schema.reParcelVersions)
      .where(inArray(schema.reParcelVersions.parcelId, parcelIds));
    await database
      .delete(schema.reParcels)
      .where(inArray(schema.reParcels.parcelId, parcelIds));
  }
  await client.end();
});

/** Lo que el repositorio de `F13-02` escribiría por una revisión. */
function revisionRow(listingId: string, revision: ListingRevision) {
  return {
    listingId,
    revision: revision.revision,
    captureContract: "listing-capture-1.0.0",
    revisionRule: LISTING_REVISION_VERSION,
    observedAt: new Date(revision.observedAt),
    recordedAt,
    pageKind: revision.pageKind,
    parseBasis: revision.parseBasis,
    status: revision.status,
    removalEvidence: revision.removalEvidence,
    detailSeen: revision.detailSeen,
    contentHash: revision.contentHash,
    ...revision.facts,
    amenities: [...revision.facts.amenities],
    legalFlags: [...revision.facts.legalFlags],
    photoDhashes: [...revision.facts.photoDhashes],
  };
}

async function insertListing(raw: unknown) {
  const capture = listingCaptureSchema.parse(raw);
  const plan = planListingCapture({ existing: null, capture });
  if (plan.kind !== "new_listing") throw new Error("expected a new listing");
  const listingId = randomUUID();
  listingIds.push(listingId);
  await database.insert(schema.reListings).values({
    listingId,
    sourceId: plan.listing.source,
    // Un ID por corrida: la base de test se comparte entre corridas.
    externalId: `${plan.listing.externalId}-${listingId.slice(0, 8)}`,
    canonicalUrl: plan.listing.canonicalUrl,
    firstSeenAt: new Date(plan.listing.firstSeenAt),
    lastSeenAt: new Date(plan.listing.lastSeenAt),
  });
  const row = revisionRow(listingId, plan.revision);
  await database.insert(schema.reListingRevisions).values(row);
  return { listingId, row };
}

const rollback = readFileSync(
  "drizzle/rollback/0060_real_estate_identity.down.sql",
  "utf8",
);
const up = readFileSync("drizzle/0060_real_estate_identity.sql", "utf8");
const dedupRollbackBody = readFileSync(
  "drizzle/rollback/0062_real_estate_dedup.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const dedupUp = readFileSync("drizzle/0062_real_estate_dedup.sql", "utf8");
const portfolioRollbackBody = readFileSync(
  "drizzle/rollback/0065_real_estate_portfolio.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const negotiationRollbackBody = readFileSync(
  "drizzle/rollback/0064_real_estate_negotiation.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const locationRollbackBody = readFileSync(
  "drizzle/rollback/0061_real_estate_location.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const sequenceRollbackBody = readFileSync(
  "drizzle/rollback/0067_real_estate_portal_sequence.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const sequenceUp = readFileSync(
  "drizzle/0067_real_estate_portal_sequence.sql",
  "utf8",
);
const photoRollbackBody = readFileSync(
  "drizzle/rollback/0077_real_estate_cover_photo.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const photoUp = readFileSync(
  "drizzle/0077_real_estate_cover_photo.sql",
  "utf8",
);
const exclusionRollbackBody = readFileSync(
  "drizzle/rollback/0070_real_estate_listing_exclusions.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const exclusionUp = readFileSync(
  "drizzle/0070_real_estate_listing_exclusions.sql",
  "utf8",
);
const removalRollbackBody = readFileSync(
  "drizzle/rollback/0079_real_estate_listing_removals.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");
const removalUp = readFileSync(
  "drizzle/0079_real_estate_listing_removals.sql",
  "utf8",
);
/** El rollback trae su propia transacción; adentro del test manda la del test. */
const rollbackBody = rollback
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

describe("PostgreSQL real-estate identity (migration 0060)", () => {
  it("supports the paired rollback and a clean reapply on the disposable test database", async () => {
    await expect(
      database.transaction(async (transaction) => {
        // La 0070, la 0065, la 0064, la 0062 y la 0061 cuelgan de estas tablas: se deshacen primero.
        await transaction.execute(sql`delete from re_listing_exclusions`);
        await transaction.execute(sql.raw(exclusionRollbackBody));
        await transaction.execute(sql`delete from re_portfolio`);
        await transaction.execute(sql.raw(portfolioRollbackBody));
        await transaction.execute(sql`delete from re_negotiation`);
        await transaction.execute(sql.raw(negotiationRollbackBody));
        await transaction.execute(sql`delete from re_listing_match_decisions`);
        await transaction.execute(sql.raw(dedupRollbackBody));
        await transaction.execute(sql`delete from re_listing_locations`);
        await transaction.execute(sql`delete from re_zoning_queries`);
        await transaction.execute(sql.raw(locationRollbackBody));
        await transaction.execute(sql`delete from re_listing_revisions`);
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_listings') as name`,
        );
        expect(absent!.name).toBeNull();
        for (const statement of up.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        const [present] = await transaction.execute(
          sql`select to_regclass('public.re_listing_revisions') as name`,
        );
        expect(present!.name).toBe("re_listing_revisions");
        // Restituye todo el estado del test: nunca se ejecuta sobre la base personal.
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });

  it("rolls 0062 back and reapplies it, and refuses while an owner decision exists (F13-05)", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_listing_match_decisions`);
        await transaction.execute(sql.raw(dedupRollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_listing_photo_fingerprints') as name`,
        );
        expect(absent!.name).toBeNull();
        for (const statement of dedupUp.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");

    const first = await insertListing(PRICE_CUTS_TWICE.captures[0]);
    const second = await insertListing({
      ...PRICE_CUTS_TWICE.captures[0],
      externalId: `SYN-DEDUP-${randomUUID().slice(0, 8)}`,
    });
    const [a, b] = [first.listingId, second.listingId].sort();
    await expect(
      database.transaction(async (transaction) => {
        await transaction.insert(schema.reListingMatchDecisions).values({
          listingA: a,
          listingB: b,
          revision: 1,
          decision: "dismissed",
          decidedAt: new Date(),
          recordedAt: new Date(),
        });
        await transaction.execute(sql.raw(dedupRollbackBody));
      }),
    ).rejects.toThrow(/owner match decisions exist/u);
    // El par va ordenado: al revés lo niega el check.
    await expect(
      database.insert(schema.reListingMatchDecisions).values({
        listingA: b,
        listingB: a,
        revision: 1,
        decision: "confirmed",
        decidedAt: new Date(),
        recordedAt: new Date(),
      }),
    ).rejects.toThrow();
  });

  it("refuses to roll back while captured listings exist", async () => {
    await insertListing(PRICE_CUTS_TWICE.captures[0]);
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/re_listing_revisions holds captured listings/u);
  });

  it("round-trips a revision exactly, decimals and sets included", async () => {
    const { listingId, row } = await insertListing(
      PRICE_CUTS_TWICE.captures[0],
    );
    const [stored] = await database
      .select()
      .from(schema.reListingRevisions)
      .where(eq(schema.reListingRevisions.listingId, listingId));
    expect(stored).toEqual(row);
    expect(stored!.coveredAreaM2).toBe("72.5");
    expect(stored!.priceAmount).toBe("120000");
  });

  it("stores «consultar precio» with a null price and a shared pin as given", async () => {
    const { row } = await insertListing(SHARED_PIN.captures[2]);
    expect(row.priceStatus).toBe("on_request");
    expect(row.priceAmount).toBeNull();
    expect(row.latitude).toBe(SHARED_PIN.latitude);
  });

  it("mirrors the contract: a zero price, a foreign amenity or a dangling removal are refused", async () => {
    const { listingId, row } = await insertListing(
      PRICE_CUTS_TWICE.captures[0],
    );
    const next = { ...row, revision: 2 };
    for (const [index, broken] of [
      { ...next, priceAmount: "0" },
      { ...next, amenities: ["jacuzzi"] },
      { ...next, status: "removed" },
      { ...next, priceStatus: "on_request" },
      { ...next, coveredAreaM2: "-1" },
      { ...next, photoDhashes: Array(6).fill("0123456789abcdef") },
      // Las ramas con NULL: un check desconocido pasaría.
      { ...next, priceAmount: null },
      { ...next, priceCurrency: null },
      { ...next, expensesCurrency: null },
      { ...next, latitude: "-31.4" },
    ].entries()) {
      await expect(
        database.insert(schema.reListingRevisions).values(broken),
        `broken row ${index}`,
      ).rejects.toThrow();
    }
    await expect(
      database
        .insert(schema.reListingRevisions)
        .values({ ...row, listingId: listingId, revision: 1 }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.reListings).values({
        listingId: randomUUID(),
        sourceId: "remax-ar",
        externalId: "SYN-X",
        canonicalUrl: "https://www.remax.com.ar/x?utm=1",
        firstSeenAt: recordedAt,
        lastSeenAt: recordedAt,
      }),
    ).rejects.toThrow();
  });

  it("keeps one open version per parcel and per nomenclature", async () => {
    const parcelId = randomUUID();
    parcelIds.push(parcelId);
    const suffix = String(Math.floor(Math.random() * 1000)).padStart(3, "0");
    const nomenclature = `1101019898${suffix}001`;
    await database
      .insert(schema.reParcels)
      .values({ parcelId, createdAt: recordedAt });
    const version = {
      parcelId,
      version: 1,
      provincialNomenclature: nomenclature,
      municipalNomenclature: null,
      landAreaM2: SUBDIVIDED_PARCEL.parcel.landAreaM2,
      validFrom: SUBDIVIDED_PARCEL.parcel.validFrom,
      validTo: null,
      endedBy: null,
      closedObservedAt: null,
      sourceId: "synthetic-cadastre",
      observedAt: new Date(SUBDIVIDED_PARCEL.parcel.observedAt),
      recordedAt,
    };
    await database.insert(schema.reParcelVersions).values(version);
    await expect(
      database
        .insert(schema.reParcelVersions)
        .values({ ...version, version: 2 }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.reParcelVersions).values({
        ...version,
        version: 2,
        validTo: "2026-03-01",
        endedBy: "subdivision",
        closedObservedAt: null,
      }),
    ).rejects.toThrow();
  });
});

describe("PostgreSQL listing portal sequence (migration 0067)", () => {
  it("rolls 0067 back and reapplies it; the check refuses a zero", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(sequenceRollbackBody));
        const [absent] = await transaction.execute(
          sql`select count(*)::int as n from information_schema.columns where table_name = 're_listings' and column_name = 'portal_sequence'`,
        );
        expect(absent!.n).toBe(0);
        for (const statement of sequenceUp.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");

    const { listingId } = await insertListing({
      ...PRICE_CUTS_TWICE.captures[0],
      externalId: `SYN-SEQ-${randomUUID().slice(0, 8)}`,
    });
    const refused = await database
      .update(schema.reListings)
      .set({ portalSequence: 0 })
      .where(sql`${schema.reListings.listingId} = ${listingId}`)
      .then(
        () => null,
        (error: unknown) => error as { cause?: { constraint_name?: string } },
      );
    expect(refused?.cause?.constraint_name).toBe(
      "re_listings_portal_sequence_check",
    );
  });
});

describe("PostgreSQL listing cover photo (migration 0077)", () => {
  it("rolls 0077 back and reapplies it; the check refuses anything but a bare https URL", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(photoRollbackBody));
        const [absent] = await transaction.execute(
          sql`select count(*)::int as n from information_schema.columns where table_name = 're_listings' and column_name = 'cover_photo_url'`,
        );
        expect(absent!.n).toBe(0);
        for (const statement of photoUp.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");

    const { listingId } = await insertListing({
      ...PRICE_CUTS_TWICE.captures[0],
      externalId: `SYN-PHOTO-${randomUUID().slice(0, 8)}`,
    });
    for (const coverPhotoUrl of [
      "http://cdn.example/a.webp",
      "https://cdn.example/a.webp?x=1",
      "javascript:alert(1)",
    ]) {
      const refused = await database
        .update(schema.reListings)
        .set({ coverPhotoUrl })
        .where(sql`${schema.reListings.listingId} = ${listingId}`)
        .then(
          () => null,
          (error: unknown) => error as { cause?: { constraint_name?: string } },
        );
      expect(refused?.cause?.constraint_name, coverPhotoUrl).toBe(
        "re_listings_cover_photo_check",
      );
    }
  });
});

describe("PostgreSQL listing exclusions (migration 0070)", () => {
  it("rolls 0070 back and reapplies it, and refuses while an owner decision exists (F13-26)", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_listing_exclusions`);
        await transaction.execute(sql.raw(exclusionRollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_listing_exclusions') as name`,
        );
        expect(absent!.name).toBeNull();
        for (const statement of exclusionUp.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");

    const { listingId } = await insertListing({
      ...PRICE_CUTS_TWICE.captures[0],
      externalId: `SYN-EXCL-${randomUUID().slice(0, 8)}`,
    });
    await expect(
      database.transaction(async (transaction) => {
        await transaction.insert(schema.reListingExclusions).values({
          listingId,
          revision: 1,
          basis: "owner",
          decision: "exclude",
          decidedAt: new Date(),
          recordedAt: new Date(),
        });
        await transaction.execute(sql.raw(exclusionRollbackBody));
      }),
    ).rejects.toThrow();
  });
});

describe("PostgreSQL listing removals (migration 0079)", () => {
  it("rolls 0079 back and reapplies it, and refuses while a declared removal exists (F13-33)", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(removalRollbackBody));
        for (const statement of removalUp.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");

    const { listingId } = await insertListing({
      ...PRICE_CUTS_TWICE.captures[0],
      externalId: `SYN-GONE-${randomUUID().slice(0, 8)}`,
    });
    const refused = await database
      .transaction(async (transaction) => {
        await transaction
          .update(schema.reListingRevisions)
          .set({ status: "removed", removalEvidence: "owner_declared" })
          .where(sql`${schema.reListingRevisions.listingId} = ${listingId}`);
        await transaction.execute(sql.raw(removalRollbackBody));
      })
      .then(
        () => null,
        (error: unknown) => error as { cause?: { message?: string } },
      );
    expect(refused?.cause?.message).toContain("listing removals exist");
  });
});
