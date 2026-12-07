import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { ListingRef } from "@/modules/real-estate/application/listing-store";
import type { NegotiationStore } from "@/modules/real-estate/application/negotiation-store";
import {
  type NegotiationCase,
  foldNegotiation,
  isRedundantEntry,
  type NegotiationEntry,
  type NegotiationEntryInput,
} from "@/modules/real-estate/domain/negotiation-log";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Row = typeof schema.reNegotiation.$inferSelect;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const NEGOTIATION_LOCK_NAMESPACE = 20_591;

/** `numeric` llega con su escala (`100000.00`): se devuelve canónico. */
function canonicalAmount(value: string): string {
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.replace(/0+$/u, "");
  return trimmed === "" ? whole : `${whole}.${trimmed}`;
}

function entryOf(row: Row): NegotiationEntry {
  const base = {
    sequence: row.sequence,
    recordedAt: row.recordedAt.toISOString(),
  };
  if (row.kind === "case")
    return {
      ...base,
      kind: "case",
      frozen: {
        dealCase: row.dealCase as NegotiationCase,
        version: row.caseVersion!,
        inputHash: row.caseInputHash!,
        maxPurchaseUsd: row.caseMaxPurchaseUsd!,
        askingUsd: row.caseAskingUsd!,
      },
    };
  if (row.kind === "outcome")
    return {
      ...base,
      kind: "outcome",
      outcome: row.outcome as "open" | "accepted" | "rejected" | "withdrawn",
      occurredOn: row.occurredOn!,
    };
  return {
    ...base,
    kind: "offer",
    party: row.party as "owner" | "seller",
    amount: canonicalAmount(row.amount!),
    currency: row.currency as "USD" | "ARS",
    occurredOn: row.occurredOn!,
    conditions: row.conditions,
  };
}

function valuesOf(entry: NegotiationEntryInput) {
  if (entry.kind === "case")
    return {
      kind: "case",
      dealCase: entry.frozen.dealCase,
      caseVersion: entry.frozen.version,
      caseInputHash: entry.frozen.inputHash,
      caseMaxPurchaseUsd: Math.round(entry.frozen.maxPurchaseUsd),
      caseAskingUsd: Math.round(entry.frozen.askingUsd),
    };
  if (entry.kind === "outcome")
    return {
      kind: "outcome",
      outcome: entry.outcome,
      occurredOn: entry.occurredOn,
    };
  return {
    kind: "offer",
    party: entry.party,
    amount: entry.amount,
    currency: entry.currency,
    occurredOn: entry.occurredOn,
    conditions: entry.conditions,
  };
}

export function createPostgresNegotiationStore(
  database: Database,
): NegotiationStore {
  const listings = schema.reListings;
  const negotiation = schema.reNegotiation;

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
        .from(negotiation)
        .where(eq(negotiation.listingId, listingId))
        .orderBy(asc(negotiation.sequence));
      return rows.map(entryOf);
    },

    async append(ref, entry, recordedAt) {
      const listingId = await listingIdOf(ref);
      if (listingId === null) return "unknown_listing";
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${NEGOTIATION_LOCK_NAMESPACE}::int4, hashtext(${listingId}::text))`,
        );
        const rows = await tx
          .select()
          .from(negotiation)
          .where(eq(negotiation.listingId, listingId))
          .orderBy(asc(negotiation.sequence));
        const state = foldNegotiation(rows.map(entryOf));
        if (isRedundantEntry(state, entry)) return "unchanged" as const;
        await tx.insert(negotiation).values({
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
