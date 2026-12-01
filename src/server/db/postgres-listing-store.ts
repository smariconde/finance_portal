import "server-only";

import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  ListingRef,
  ListingStore,
  MarketListing,
  StoredListingHistory,
  StoredMatchDecision,
} from "@/modules/real-estate/application/listing-store";
import {
  LISTING_CAPTURE_VERSION,
  type RealEstatePortal,
} from "@/modules/real-estate/domain/listing-capture";
import {
  LISTING_REVISION_VERSION,
  planListingCapture,
  planPhotoFingerprint,
  type ListingRevision,
  type StoredListing,
} from "@/modules/real-estate/domain/listing-revisions";
import { PHOTO_DHASH_VERSION } from "@/modules/real-estate/domain/photo-dhash";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type ListingRow = typeof schema.reListings.$inferSelect;
type RevisionRow = typeof schema.reListingRevisions.$inferSelect;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const LISTING_LOCK_NAMESPACE = 20_589;

function revisionOf(row: RevisionRow): ListingRevision {
  return {
    revision: row.revision,
    observedAt: row.observedAt.toISOString(),
    pageKind: row.pageKind as ListingRevision["pageKind"],
    parseBasis: row.parseBasis as ListingRevision["parseBasis"],
    status: row.status as ListingRevision["status"],
    removalEvidence: row.removalEvidence as ListingRevision["removalEvidence"],
    detailSeen: row.detailSeen,
    contentHash: row.contentHash,
    facts: {
      operation: row.operation as ListingRevision["facts"]["operation"],
      propertyType:
        row.propertyType as ListingRevision["facts"]["propertyType"],
      priceAmount: row.priceAmount,
      priceStatus: row.priceStatus as ListingRevision["facts"]["priceStatus"],
      priceCurrency:
        row.priceCurrency as ListingRevision["facts"]["priceCurrency"],
      expensesAmount: row.expensesAmount,
      expensesCurrency:
        row.expensesCurrency as ListingRevision["facts"]["expensesCurrency"],
      coveredAreaM2: row.coveredAreaM2,
      totalAreaM2: row.totalAreaM2,
      landAreaM2: row.landAreaM2,
      rooms: row.rooms,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      parkingSpaces: row.parkingSpaces,
      ageYears: row.ageYears,
      floor: row.floor,
      amenities: row.amenities as ListingRevision["facts"]["amenities"],
      condition: row.condition as ListingRevision["facts"]["condition"],
      legalFlags: row.legalFlags as ListingRevision["facts"]["legalFlags"],
      addressDeclared: row.addressDeclared,
      neighborhood: row.neighborhood,
      latitude: row.latitude,
      longitude: row.longitude,
      agency: row.agency,
      publishedAt: row.publishedAt,
      descriptionSimhash: row.descriptionSimhash,
      photoDhashes: row.photoDhashes,
      photoCount: row.photoCount,
    },
  };
}

function revisionRow(
  listingId: string,
  revision: ListingRevision,
  recordedAt: string,
): typeof schema.reListingRevisions.$inferInsert {
  const facts = revision.facts;
  return {
    listingId,
    revision: revision.revision,
    captureContract: LISTING_CAPTURE_VERSION,
    revisionRule: LISTING_REVISION_VERSION,
    observedAt: new Date(revision.observedAt),
    recordedAt: new Date(recordedAt),
    pageKind: revision.pageKind,
    parseBasis: revision.parseBasis,
    status: revision.status,
    removalEvidence: revision.removalEvidence,
    detailSeen: revision.detailSeen,
    contentHash: revision.contentHash,
    ...facts,
    amenities: [...facts.amenities],
    legalFlags: [...facts.legalFlags],
    photoDhashes: [...facts.photoDhashes],
  };
}

function listingOf(row: ListingRow) {
  return {
    source: row.sourceId as RealEstatePortal,
    externalId: row.externalId,
    canonicalUrl: row.canonicalUrl,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

/**
 * Los avisos de la Fase 13 (ADR 0089, Decisión 3). Cada captura toma un lock
 * consultivo por `(fuente, id externo)` antes de leer, así dos pestañas que
 * envían el mismo aviso aplican la regla una después de la otra y la cadena
 * nunca tiene dos revisiones con el mismo número.
 */
export function createPostgresListingStore(database: Database): ListingStore {
  const listings = schema.reListings;
  const revisions = schema.reListingRevisions;
  const fingerprints = schema.reListingPhotoFingerprints;
  const decisions = schema.reListingMatchDecisions;

  async function listingIdOf(ref: ListingRef): Promise<string | null> {
    const [row] = await database
      .select({ listingId: listings.listingId })
      .from(listings)
      .where(
        and(
          eq(listings.sourceId, ref.source),
          eq(listings.externalId, ref.externalId),
        ),
      )
      .limit(1);
    return row?.listingId ?? null;
  }

  return {
    async applyCapture(capture, recordedAt) {
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${LISTING_LOCK_NAMESPACE}::int4, hashtext(${`${capture.source}:${capture.externalId}`}::text))`,
        );
        const [listing] = await tx
          .select()
          .from(listings)
          .where(
            and(
              eq(listings.sourceId, capture.source),
              eq(listings.externalId, capture.externalId),
            ),
          )
          .limit(1);
        let existing: StoredListing | null = null;
        if (listing !== undefined) {
          const [latest] = await tx
            .select()
            .from(revisions)
            .where(eq(revisions.listingId, listing.listingId))
            .orderBy(desc(revisions.revision))
            .limit(1);
          if (latest === undefined) throw new Error("listing_without_revision");
          existing = { ...listingOf(listing), latest: revisionOf(latest) };
        }

        const plan = planListingCapture({ existing, capture });
        let fingerprintListingId: string | null = listing?.listingId ?? null;
        switch (plan.kind) {
          case "new_listing": {
            const listingId = randomUUID();
            fingerprintListingId = listingId;
            await tx.insert(listings).values({
              listingId,
              sourceId: plan.listing.source,
              externalId: plan.listing.externalId,
              canonicalUrl: plan.listing.canonicalUrl,
              firstSeenAt: new Date(plan.listing.firstSeenAt),
              lastSeenAt: new Date(plan.listing.lastSeenAt),
              portalSequence: capture.portalSequence ?? null,
            });
            await tx
              .insert(revisions)
              .values(revisionRow(listingId, plan.revision, recordedAt));
            break;
          }
          case "revision":
            await tx
              .update(listings)
              .set({
                canonicalUrl: plan.canonicalUrl,
                lastSeenAt: new Date(plan.lastSeenAt),
              })
              .where(eq(listings.listingId, listing!.listingId));
            await tx
              .insert(revisions)
              .values(
                revisionRow(listing!.listingId, plan.revision, recordedAt),
              );
            break;
          case "seen":
            await tx
              .update(listings)
              .set({
                canonicalUrl: plan.canonicalUrl,
                lastSeenAt: new Date(plan.lastSeenAt),
              })
              .where(eq(listings.listingId, listing!.listingId));
            break;
          case "out_of_order":
            await tx
              .update(listings)
              .set({ firstSeenAt: new Date(plan.firstSeenAt) })
              .where(eq(listings.listingId, listing!.listingId));
            break;
        }

        // El número de alta se escribe una vez, con la primera tarjeta que lo
        // trae (`F13-16`); uno distinto después no lo reescribe.
        if (
          listing !== undefined &&
          listing.portalSequence === null &&
          capture.portalSequence != null
        ) {
          await tx
            .update(listings)
            .set({ portalSequence: capture.portalSequence })
            .where(
              and(
                eq(listings.listingId, listing.listingId),
                isNull(listings.portalSequence),
              ),
            );
        }

        // Las huellas de fotos van aparte de las revisiones (`F13-05`).
        if (plan.kind !== "out_of_order" && fingerprintListingId !== null) {
          const [current] = await tx
            .select()
            .from(fingerprints)
            .where(eq(fingerprints.listingId, fingerprintListingId))
            .orderBy(desc(fingerprints.revision))
            .limit(1);
          const next = planPhotoFingerprint(
            current?.photoDhashes ?? null,
            capture,
          );
          if (next !== null) {
            await tx.insert(fingerprints).values({
              listingId: fingerprintListingId,
              revision: (current?.revision ?? 0) + 1,
              dhashVersion: PHOTO_DHASH_VERSION,
              photoDhashes: [...next],
              observedAt: new Date(capture.capturedAt),
              recordedAt: new Date(recordedAt),
            });
          }
        }
        return plan.kind;
      });
    },

    async readListing(source, externalId) {
      const [listing] = await database
        .select()
        .from(listings)
        .where(
          and(
            eq(listings.sourceId, source),
            eq(listings.externalId, externalId),
          ),
        )
        .limit(1);
      if (listing === undefined) return null;
      const rows = await database
        .select()
        .from(revisions)
        .where(eq(revisions.listingId, listing.listingId))
        .orderBy(asc(revisions.revision));
      const history: StoredListingHistory = {
        ...listingOf(listing),
        revisions: rows.map(revisionOf),
      };
      return history;
    },

    async readMarket() {
      const [listingRows, revisionRows, fingerprintRows, decisionRows] =
        await Promise.all([
          database.select().from(listings),
          database
            .select()
            .from(revisions)
            .orderBy(revisions.listingId, asc(revisions.revision)),
          database
            .selectDistinctOn([fingerprints.listingId])
            .from(fingerprints)
            .orderBy(fingerprints.listingId, desc(fingerprints.revision)),
          database
            .selectDistinctOn([decisions.listingA, decisions.listingB])
            .from(decisions)
            .orderBy(
              decisions.listingA,
              decisions.listingB,
              desc(decisions.revision),
            ),
        ]);
      const chains = new Map<string, ListingRevision[]>();
      for (const row of revisionRows) {
        const chain = chains.get(row.listingId);
        if (chain === undefined) chains.set(row.listingId, [revisionOf(row)]);
        else chain.push(revisionOf(row));
      }
      const hashes = new Map(
        fingerprintRows.map((row) => [row.listingId, row.photoDhashes]),
      );
      const refs = new Map<string, ListingRef>();
      const market: MarketListing[] = [];
      for (const row of listingRows) {
        const chain = chains.get(row.listingId);
        if (chain === undefined) continue;
        refs.set(row.listingId, {
          source: row.sourceId as RealEstatePortal,
          externalId: row.externalId,
        });
        market.push({
          ...listingOf(row),
          revisions: chain,
          photoDhashes: hashes.get(row.listingId) ?? [],
          portalSequence: row.portalSequence,
        });
      }
      const ownerDecisions: StoredMatchDecision[] = decisionRows.flatMap(
        (row) => {
          const a = refs.get(row.listingA);
          const b = refs.get(row.listingB);
          return a === undefined || b === undefined
            ? []
            : [
                {
                  a,
                  b,
                  decision: row.decision as StoredMatchDecision["decision"],
                  decidedAt: row.decidedAt.toISOString(),
                },
              ];
        },
      );
      return { listings: market, decisions: ownerDecisions };
    },

    async recordMatchDecision({ a, b, decision, decidedAt }) {
      const [idA, idB] = await Promise.all([listingIdOf(a), listingIdOf(b)]);
      if (idA === null || idB === null || idA === idB) return "unknown_listing";
      const [listingA, listingB] = idA < idB ? [idA, idB] : [idB, idA];
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${LISTING_LOCK_NAMESPACE}::int4, hashtext(${`pair:${listingA}:${listingB}`}::text))`,
        );
        const [current] = await tx
          .select()
          .from(decisions)
          .where(
            and(
              eq(decisions.listingA, listingA),
              eq(decisions.listingB, listingB),
            ),
          )
          .orderBy(desc(decisions.revision))
          .limit(1);
        if (current?.decision === decision) return "unchanged" as const;
        await tx.insert(decisions).values({
          listingA,
          listingB,
          revision: (current?.revision ?? 0) + 1,
          decision,
          decidedAt: new Date(decidedAt),
          recordedAt: new Date(),
        });
        return "recorded" as const;
      });
    },

    async listRecent(limit) {
      const recent = await database
        .select()
        .from(listings)
        .orderBy(desc(listings.lastSeenAt))
        .limit(limit);
      if (recent.length === 0) return [];
      const latest = await database
        .selectDistinctOn([revisions.listingId])
        .from(revisions)
        .where(
          sql`${revisions.listingId} in (${sql.join(
            recent.map((row) => sql`${row.listingId}::uuid`),
            sql`, `,
          )})`,
        )
        .orderBy(revisions.listingId, desc(revisions.revision));
      const byListing = new Map(latest.map((row) => [row.listingId, row]));
      return recent.flatMap((row) => {
        const revision = byListing.get(row.listingId);
        return revision === undefined
          ? []
          : [{ ...listingOf(row), latest: revisionOf(revision) }];
      });
    },
  };
}
