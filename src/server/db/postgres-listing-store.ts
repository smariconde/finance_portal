import "server-only";

import { randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  ListingMarket,
  ListingRef,
  ListingStore,
  MarketListing,
  StoredExclusion,
  StoredListingHistory,
  StoredMatchDecision,
} from "@/modules/real-estate/application/listing-store";
import {
  ownerEntryChanges,
  planRuleEntry,
  type ExclusionEntry,
  type LatestExclusionEntries,
} from "@/modules/real-estate/domain/listing-exclusion";
import {
  planOwnerStatus,
  planPortalRemoval,
} from "@/modules/real-estate/domain/listing-removal";
import type { RemovalOutcome } from "@/modules/real-estate/domain/listing-removal-contract";
import type { NotPropertyReason } from "@/modules/real-estate/domain/sale-object";
import {
  LISTING_CAPTURE_VERSION,
  type RealEstatePortal,
  type SellerTag,
} from "@/modules/real-estate/domain/listing-capture";
import {
  LISTING_REVISION_VERSION,
  nextRentalTerms,
  nextSellerTags,
  planListingCapture,
  planPhotoFingerprint,
  type ListingRevision,
  type StoredListing,
} from "@/modules/real-estate/domain/listing-revisions";
import { PHOTO_DHASH_VERSION } from "@/modules/real-estate/domain/photo-dhash";
import type { RentalTerms } from "@/modules/real-estate/domain/rental-terms";

import {
  readWholeTable,
  rowsOf,
  type RowSource,
  type RowTable,
} from "@/server/read-cache/row-diff";

import {
  createPostgresRowSource,
  rowDigest,
  rowKey,
} from "./postgres-row-source";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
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

type ExclusionRow = typeof schema.reListingExclusions.$inferSelect;

function exclusionEntryOf(row: ExclusionRow): ExclusionEntry {
  const decidedAt = row.decidedAt.toISOString();
  if (row.basis === "owner")
    return {
      basis: "owner",
      decision: row.decision as "exclude" | "include",
      decidedAt,
    };
  return row.decision === "propose"
    ? {
        basis: "rule",
        decision: "propose",
        reason: row.reason as NotPropertyReason,
        phrase: row.phrase!,
        ruleVersion: row.ruleVersion!,
        decidedAt,
      }
    : {
        basis: "rule",
        decision: "clear",
        ruleVersion: row.ruleVersion!,
        decidedAt,
      };
}

function exclusionRow(
  listingId: string,
  revision: number,
  entry: ExclusionEntry,
  recordedAt: string,
): typeof schema.reListingExclusions.$inferInsert {
  return {
    listingId,
    revision,
    basis: entry.basis,
    decision: entry.decision,
    reason: "reason" in entry ? entry.reason : null,
    phrase: "phrase" in entry ? entry.phrase : null,
    ruleVersion: "ruleVersion" in entry ? entry.ruleVersion : null,
    decidedAt: new Date(entry.decidedAt),
    recordedAt: new Date(recordedAt),
  };
}

/** La última entrada de cada base, a partir de las filas de un aviso. */
function latestEntriesOf(
  rows: readonly ExclusionRow[],
): LatestExclusionEntries {
  let owner: LatestExclusionEntries["owner"] = null;
  let rule: LatestExclusionEntries["rule"] = null;
  for (const row of [...rows].sort((a, b) => a.revision - b.revision)) {
    const entry = exclusionEntryOf(row);
    if (entry.basis === "owner") owner = entry;
    else rule = entry;
  }
  return { owner, rule };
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

type FingerprintRow = {
  readonly listingId: string;
  readonly photoDhashes: string[];
};

/** Las tres tablas que crecen con cada aviso; las decisiones son decenas. */
export type ListingRowTables = {
  readonly listings: RowTable<ListingRow>;
  readonly revisions: RowTable<RevisionRow>;
  readonly fingerprints: RowTable<FingerprintRow>;
};

/** Revisión con ancho fijo: el orden de texto de la clave es el numérico. */
const paddedRevision = (revision: unknown) =>
  sql`lpad(${revision}::text, 6, '0')`;

/** Las tablas del mercado, leídas por huella (`F15-29`, ADR 0090). */
export function createListingRowSources(database: Database): {
  readonly [K in keyof ListingRowTables]: RowSource<
    ListingRowTables[K] extends RowTable<infer Row> ? Row : never
  >;
} {
  const listings = schema.reListings;
  const revisions = schema.reListingRevisions;
  const fingerprints = schema.reListingPhotoFingerprints;
  return {
    listings: createPostgresRowSource<ListingRow>(database, {
      name: "listing-store.listings",
      dates: ["firstSeenAt", "lastSeenAt"],
      latest: database
        .select({
          ...getTableColumns(listings),
          key: rowKey(sql`${listings.listingId}::text`),
          digest: rowDigest(listings),
        })
        .from(listings)
        .as("latest"),
    }),
    revisions: createPostgresRowSource<RevisionRow>(database, {
      name: "listing-store.revisions",
      dates: ["observedAt", "recordedAt"],
      latest: database
        .select({
          ...getTableColumns(revisions),
          key: rowKey(
            sql`${revisions.listingId}::text || ':' || ${paddedRevision(revisions.revision)}`,
          ),
          digest: rowDigest(revisions),
        })
        .from(revisions)
        .as("latest"),
    }),
    fingerprints: createPostgresRowSource<FingerprintRow>(database, {
      name: "listing-store.fingerprints",
      dates: [],
      latest: database
        .selectDistinctOn([fingerprints.listingId], {
          listingId: fingerprints.listingId,
          photoDhashes: fingerprints.photoDhashes,
          key: rowKey(sql`${fingerprints.listingId}::text`),
          digest: rowDigest(fingerprints),
        })
        .from(fingerprints)
        .orderBy(fingerprints.listingId, desc(fingerprints.revision))
        .as("latest"),
    }),
  };
}

/** Una fila que no cambió es el mismo objeto: su revisión se arma una vez. */
const revisionMemo = new WeakMap<RevisionRow, ListingRevision>();

function knownRevisionOf(row: RevisionRow): ListingRevision {
  let revision = revisionMemo.get(row);
  if (revision === undefined) {
    revision = revisionOf(row);
    revisionMemo.set(row, revision);
  }
  return revision;
}

/** El mercado a partir de sus tablas; las decisiones del owner se leen acá. */
export async function assembleListingMarket(
  database: Database,
  tables: ListingRowTables,
): Promise<ListingMarket> {
  const decisions = schema.reListingMatchDecisions;
  const [decisionRows, exclusionRows] = await Promise.all([
    database
      .selectDistinctOn([decisions.listingA, decisions.listingB])
      .from(decisions)
      .orderBy(
        decisions.listingA,
        decisions.listingB,
        desc(decisions.revision),
      ),
    database.select().from(schema.reListingExclusions),
  ]);
  const chains = new Map<string, ListingRevision[]>();
  for (const row of rowsOf(tables.revisions)) {
    const chain = chains.get(row.listingId);
    const revision = knownRevisionOf(row);
    if (chain === undefined) chains.set(row.listingId, [revision]);
    else chain.push(revision);
  }
  const hashes = new Map(
    rowsOf(tables.fingerprints).map((row) => [row.listingId, row.photoDhashes]),
  );
  const refs = new Map<string, ListingRef>();
  const market: MarketListing[] = [];
  for (const row of rowsOf(tables.listings)) {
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
      coverPhotoUrl: row.coverPhotoUrl,
      sellerTags: (row.sellerTags as SellerTag[] | null) ?? null,
      rentalTerms: (row.rentalTerms as RentalTerms | null) ?? null,
    });
  }
  const ownerDecisions: StoredMatchDecision[] = decisionRows.flatMap((row) => {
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
  });
  const exclusionsOf = new Map<string, ExclusionRow[]>();
  for (const row of exclusionRows) {
    const rows = exclusionsOf.get(row.listingId);
    if (rows === undefined) exclusionsOf.set(row.listingId, [row]);
    else rows.push(row);
  }
  const ownerExclusions: StoredExclusion[] = [...exclusionsOf].flatMap(
    ([listingId, rows]) => {
      const listing = refs.get(listingId);
      return listing === undefined
        ? []
        : [{ listing, latest: latestEntriesOf(rows) }];
    },
  );
  return {
    listings: market,
    decisions: ownerDecisions,
    exclusions: ownerExclusions,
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
  const exclusions = schema.reListingExclusions;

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

  /** El aviso con su última revisión, bajo el lock de su clave. */
  async function lockedListing(
    tx: Transaction,
    ref: ListingRef,
  ): Promise<{
    readonly listing: ListingRow | undefined;
    readonly existing: StoredListing | null;
  }> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(${LISTING_LOCK_NAMESPACE}::int4, hashtext(${`${ref.source}:${ref.externalId}`}::text))`,
    );
    const [listing] = await tx
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.sourceId, ref.source),
          eq(listings.externalId, ref.externalId),
        ),
      )
      .limit(1);
    if (listing === undefined) return { listing, existing: null };
    const [latest] = await tx
      .select()
      .from(revisions)
      .where(eq(revisions.listingId, listing.listingId))
      .orderBy(desc(revisions.revision))
      .limit(1);
    if (latest === undefined) throw new Error("listing_without_revision");
    return {
      listing,
      existing: { ...listingOf(listing), latest: revisionOf(latest) },
    };
  }

  return {
    async applyRemoval(removal, recordedAt) {
      // La ficha caída sólo dice su dirección: se buscan los avisos con esa
      // URL y cada uno se relee bajo su lock.
      const candidates = await database
        .select({ externalId: listings.externalId })
        .from(listings)
        .where(
          and(
            eq(listings.sourceId, removal.source),
            eq(listings.canonicalUrl, removal.canonicalUrl),
          ),
        );
      let outcome: RemovalOutcome = "unknown_listing";
      for (const { externalId } of candidates) {
        const applied = await database.transaction(async (tx) => {
          const { listing, existing } = await lockedListing(tx, {
            source: removal.source,
            externalId,
          });
          if (
            listing === undefined ||
            existing === null ||
            existing.canonicalUrl !== removal.canonicalUrl
          )
            return "unknown_listing" as const;
          const plan = planPortalRemoval(existing, removal);
          if (plan.outcome === "removed")
            await tx
              .insert(revisions)
              .values(
                revisionRow(listing.listingId, plan.revision, recordedAt),
              );
          return plan.outcome;
        });
        if (outcome !== "removed") outcome = applied;
      }
      return outcome;
    },

    async recordOwnerStatus({ listing: ref, status, decidedAt }) {
      return database.transaction(async (tx) => {
        const { listing, existing } = await lockedListing(tx, ref);
        if (listing === undefined || existing === null)
          return "unknown_listing";
        const revision = planOwnerStatus(existing, status, decidedAt);
        if (revision === null) return "unchanged";
        await tx
          .insert(revisions)
          .values(revisionRow(listing.listingId, revision, decidedAt));
        return "recorded";
      });
    },

    async applyCapture(capture, recordedAt) {
      return database.transaction(async (tx) => {
        const { listing, existing } = await lockedListing(tx, capture);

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
              coverPhotoUrl: capture.coverPhotoUrl ?? null,
              sellerTags: nextSellerTags(null, capture)?.slice() ?? null,
              rentalTerms: nextRentalTerms(null, capture),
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

        // La foto vigente es la de la última página que la trajo (`F13-18`).
        if (
          plan.kind !== "out_of_order" &&
          listing !== undefined &&
          capture.coverPhotoUrl !== undefined &&
          capture.coverPhotoUrl !== listing.coverPhotoUrl
        ) {
          await tx
            .update(listings)
            .set({ coverPhotoUrl: capture.coverPhotoUrl })
            .where(eq(listings.listingId, listing.listingId));
        }

        // Las etiquetas sin peso (`F15-01`): la ficha las dice todas, la
        // tarjeta suma; una captura tardía no las mueve.
        if (plan.kind !== "out_of_order" && listing !== undefined) {
          const stored = (listing.sellerTags as SellerTag[] | null) ?? null;
          const tags = nextSellerTags(stored, capture);
          if (
            tags !== null &&
            (stored === null || tags.join(",") !== stored.join(","))
          )
            await tx
              .update(listings)
              .set({ sellerTags: [...tags] })
              .where(eq(listings.listingId, listing.listingId));
        }

        // Cómo se alquila (`F15-16`): lo que dijo la última página que lo leyó.
        if (plan.kind !== "out_of_order" && listing !== undefined) {
          const stored = (listing.rentalTerms as RentalTerms | null) ?? null;
          const rentalTerms = nextRentalTerms(stored, capture);
          if (rentalTerms !== stored)
            await tx
              .update(listings)
              .set({ rentalTerms })
              .where(eq(listings.listingId, listing.listingId));
        }

        // Lo que la regla propone sobre qué se vende (`F13-26`) va aparte de
        // las revisiones; una captura tardía no lo mueve.
        if (
          plan.kind !== "out_of_order" &&
          fingerprintListingId !== null &&
          capture.saleObject !== undefined
        ) {
          const rows = await tx
            .select()
            .from(exclusions)
            .where(eq(exclusions.listingId, fingerprintListingId));
          const entry = planRuleEntry(
            latestEntriesOf(rows).rule,
            capture.saleObject,
            capture.capturedAt,
          );
          if (entry !== null)
            await tx
              .insert(exclusions)
              .values(
                exclusionRow(
                  fingerprintListingId,
                  rows.reduce((top, row) => Math.max(top, row.revision), 0) + 1,
                  entry,
                  recordedAt,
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

    async findByUrl(canonicalUrls) {
      if (canonicalUrls.length === 0) return null;
      const [found] = await database
        .select({
          source: listings.sourceId,
          externalId: listings.externalId,
        })
        .from(listings)
        .where(inArray(listings.canonicalUrl, [...canonicalUrls]))
        .orderBy(desc(listings.lastSeenAt))
        .limit(1);
      return found === undefined
        ? null
        : {
            source: found.source as RealEstatePortal,
            externalId: found.externalId,
          };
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
      const sources = createListingRowSources(database);
      const [listingTable, revisionTable, fingerprintTable] = await Promise.all(
        [
          readWholeTable(sources.listings),
          readWholeTable(sources.revisions),
          readWholeTable(sources.fingerprints),
        ],
      );
      return assembleListingMarket(database, {
        listings: listingTable,
        revisions: revisionTable,
        fingerprints: fingerprintTable,
      });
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

    async recordExclusion({ listing, entry }) {
      const listingId = await listingIdOf(listing);
      if (listingId === null) return "unknown_listing";
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${LISTING_LOCK_NAMESPACE}::int4, hashtext(${`${listing.source}:${listing.externalId}`}::text))`,
        );
        const rows = await tx
          .select()
          .from(exclusions)
          .where(eq(exclusions.listingId, listingId));
        if (!ownerEntryChanges(latestEntriesOf(rows).owner, entry))
          return "unchanged" as const;
        await tx
          .insert(exclusions)
          .values(
            exclusionRow(
              listingId,
              rows.reduce((top, row) => Math.max(top, row.revision), 0) + 1,
              entry,
              new Date().toISOString(),
            ),
          );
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
