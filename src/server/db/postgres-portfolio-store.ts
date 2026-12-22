import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { ListingRef } from "@/modules/real-estate/application/listing-store";
import type { PortfolioStore } from "@/modules/real-estate/application/portfolio-store";
import type { RemodelScope } from "@/modules/real-estate/domain/deal-parameters";
import {
  foldPortfolio,
  type DiscardReason,
  isRedundantPortfolioEntry,
  type Humidity,
  type Installations,
  type Noise,
  type Orientation,
  type PortfolioEntry,
  type PortfolioEntryInput,
  type PortfolioStage,
  type Structure,
} from "@/modules/real-estate/domain/listing-portfolio";
import { listingSlug } from "@/modules/real-estate/domain/listing-view";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Row = typeof schema.rePortfolio.$inferSelect;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const PORTFOLIO_LOCK_NAMESPACE = 20_592;

function entryOf(row: Row): PortfolioEntry {
  const base = {
    sequence: row.sequence,
    recordedAt: row.recordedAt.toISOString(),
  };
  if (row.kind === "stage")
    return {
      ...base,
      kind: "stage",
      stage: row.stage as PortfolioStage,
      discardReason: row.discardReason as DiscardReason | null,
    };
  if (row.kind === "scope")
    return {
      ...base,
      kind: "scope",
      chosenScope: row.chosenScope as RemodelScope | null,
    };
  return {
    ...base,
    kind: "visit",
    visitedOn: row.visitedOn!,
    humidity: row.humidity as Humidity | null,
    structure: row.structure as Structure | null,
    installations: row.installations as Installations | null,
    orientation: row.orientation as Orientation | null,
    noise: row.noise as Noise | null,
    chosenScope: row.chosenScope as RemodelScope | null,
    notes: row.notes,
  };
}

function valuesOf(entry: PortfolioEntryInput) {
  if (entry.kind === "stage")
    return {
      kind: "stage",
      stage: entry.stage,
      discardReason: entry.discardReason ?? null,
    };
  if (entry.kind === "scope")
    return { kind: "scope", chosenScope: entry.chosenScope };
  return {
    kind: "visit",
    visitedOn: entry.visitedOn,
    humidity: entry.humidity,
    structure: entry.structure,
    installations: entry.installations,
    orientation: entry.orientation,
    noise: entry.noise,
    chosenScope: entry.chosenScope,
    notes: entry.notes,
  };
}

export function createPostgresPortfolioStore(
  database: Database,
): PortfolioStore {
  const listings = schema.reListings;
  const portfolio = schema.rePortfolio;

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
    async readEntries(ref) {
      const listingId = await listingIdOf(ref);
      if (listingId === null) return null;
      const rows = await database
        .select()
        .from(portfolio)
        .where(eq(portfolio.listingId, listingId))
        .orderBy(asc(portfolio.sequence));
      return rows.map(entryOf);
    },

    async listAll() {
      const rows = await database
        .select({
          entry: portfolio,
          sourceId: listings.sourceId,
          externalId: listings.externalId,
        })
        .from(portfolio)
        .innerJoin(listings, eq(listings.listingId, portfolio.listingId))
        .orderBy(asc(portfolio.listingId), asc(portfolio.sequence));
      const byKey = new Map<string, PortfolioEntry[]>();
      for (const row of rows) {
        const key = listingSlug(
          row.sourceId as ListingRef["source"],
          row.externalId,
        );
        const list = byKey.get(key) ?? [];
        list.push(entryOf(row.entry));
        byKey.set(key, list);
      }
      return byKey;
    },

    async append(ref, entry, recordedAt) {
      const listingId = await listingIdOf(ref);
      if (listingId === null) return "unknown_listing";
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${PORTFOLIO_LOCK_NAMESPACE}::int4, hashtext(${listingId}::text))`,
        );
        const rows = await tx
          .select()
          .from(portfolio)
          .where(eq(portfolio.listingId, listingId))
          .orderBy(asc(portfolio.sequence));
        const state = foldPortfolio(rows.map(entryOf));
        if (isRedundantPortfolioEntry(state, entry))
          return "unchanged" as const;
        await tx.insert(portfolio).values({
          listingId,
          sequence: (rows.at(-1)?.sequence ?? 0) + 1,
          recordedAt: new Date(recordedAt),
          ...valuesOf(entry),
        });
        return "recorded" as const;
      });
    },
  };
}
