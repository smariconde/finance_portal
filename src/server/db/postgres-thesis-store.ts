import "server-only";

import { randomUUID } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  ThesisRevision,
  ThesisStore,
} from "@/modules/real-estate/application/thesis-store";
import {
  OWNER_EDIT,
  readProvenance,
} from "@/modules/real-estate/domain/change-provenance";
import type { ThesisDealKind } from "@/modules/real-estate/domain/real-estate-thesis";
import type { PropertyType } from "@/modules/real-estate/domain/listing-capture";
import {
  definitionOf,
  sameDefinition,
  type Thesis,
} from "@/modules/real-estate/domain/real-estate-thesis";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Row = typeof schema.reTheses.$inferSelect;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const THESIS_LOCK_NAMESPACE = 20_593;

function thesisOf(row: Row): Thesis {
  return {
    thesisId: row.thesisId,
    revision: row.revision,
    recordedAt: row.recordedAt.toISOString(),
    name: row.name,
    dealKind: row.dealKind as ThesisDealKind,
    barrios: row.barrios,
    includeNeighbors: row.includeNeighbors,
    propertyTypes: row.propertyTypes as PropertyType[],
    priceMinUsd: row.priceMinUsd,
    priceMaxUsd: row.priceMaxUsd,
    almostWithin: Number(row.almostWithin),
    archived: row.archived,
  };
}

function revisionOf(row: Row): ThesisRevision {
  return { ...thesisOf(row), provenance: readProvenance(row) };
}

export function createPostgresThesisStore(database: Database): ThesisStore {
  const theses = schema.reTheses;
  return {
    async listLatest() {
      const rows = await database
        .selectDistinctOn([theses.thesisId])
        .from(theses)
        .orderBy(theses.thesisId, desc(theses.revision));
      return rows
        .map(thesisOf)
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, "es") ||
            a.thesisId.localeCompare(b.thesisId),
        );
    },

    async listRevisions(limit) {
      const rows = await database
        .select()
        .from(theses)
        .orderBy(desc(theses.recordedAt), desc(theses.revision))
        .limit(limit);
      return rows.map(revisionOf);
    },

    async readRevision(thesisId, revision) {
      const [row] = await database
        .select()
        .from(theses)
        .where(
          and(eq(theses.thesisId, thesisId), eq(theses.revision, revision)),
        )
        .limit(1);
      return row === undefined ? null : revisionOf(row);
    },

    async append(thesisId, definition, recordedAt, write = {}) {
      const values = definitionOf(definition);
      const provenance = write.provenance ?? OWNER_EDIT;
      const row = {
        ...values,
        barrios: [...values.barrios],
        propertyTypes: [...values.propertyTypes],
        almostWithin: values.almostWithin.toFixed(2),
        recordedAt: new Date(recordedAt),
        author: provenance.author,
        reason: provenance.reason,
        undoesRevision: provenance.undoesRevision,
      };
      if (thesisId === null) {
        if ((write.baseRevision ?? 0) !== 0)
          return { result: "conflict" as const };
        const id = randomUUID();
        await database
          .insert(theses)
          .values({ thesisId: id, revision: 1, ...row });
        return { result: "recorded" as const, thesisId: id, revision: 1 };
      }
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${THESIS_LOCK_NAMESPACE}::int4, hashtext(${thesisId}::text))`,
        );
        const [latest] = await tx
          .select()
          .from(theses)
          .where(eq(theses.thesisId, thesisId))
          .orderBy(desc(theses.revision))
          .limit(1);
        if (latest === undefined) return { result: "unknown_thesis" as const };
        if (
          write.baseRevision !== undefined &&
          latest.revision !== write.baseRevision
        )
          return { result: "conflict" as const };
        if (sameDefinition(thesisOf(latest), values))
          return {
            result: "unchanged" as const,
            thesisId,
            revision: latest.revision,
          };
        await tx
          .insert(theses)
          .values({ thesisId, revision: latest.revision + 1, ...row });
        return {
          result: "recorded" as const,
          thesisId,
          revision: latest.revision + 1,
        };
      });
    },
  };
}
