import "server-only";

import { desc, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  DealSettingsRevision,
  DealSettingsStore,
} from "@/modules/real-estate/application/deal-settings-store";
import {
  OWNER_EDIT,
  readProvenance,
} from "@/modules/real-estate/domain/change-provenance";
import {
  DEAL_SETTINGS_VERSION,
  NO_SETTINGS,
  readDealSettings,
  sameSettings,
} from "@/modules/real-estate/domain/deal-settings";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const DEAL_SETTINGS_LOCK_NAMESPACE = 20_594;

function revisionOf(
  row: typeof schema.reDealSettings.$inferSelect,
): DealSettingsRevision {
  return {
    revision: row.revision,
    settings: readDealSettings(row.settings),
    recordedAt: row.recordedAt.toISOString(),
    provenance: readProvenance(row),
  };
}

export function createPostgresDealSettingsStore(
  database: Database,
): DealSettingsStore {
  const table = schema.reDealSettings;
  const latest = async (from: Pick<Database, "select">) => {
    const [row] = await from
      .select()
      .from(table)
      .orderBy(desc(table.revision))
      .limit(1);
    return row === undefined ? null : revisionOf(row);
  };
  return {
    readLatest: () => latest(database),

    async list(limit) {
      const rows = await database
        .select()
        .from(table)
        .orderBy(desc(table.revision))
        .limit(limit);
      return rows.map(revisionOf);
    },

    append(baseRevision, settings, recordedAt, provenance = OWNER_EDIT) {
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${DEAL_SETTINGS_LOCK_NAMESPACE}::int4, 0)`,
        );
        const current = await latest(tx);
        if ((current?.revision ?? 0) !== baseRevision)
          return "conflict" as const;
        if (sameSettings(current?.settings ?? NO_SETTINGS, settings))
          return "unchanged" as const;
        await tx.insert(table).values({
          revision: baseRevision + 1,
          ruleVersion: DEAL_SETTINGS_VERSION,
          settings,
          recordedAt: new Date(recordedAt),
          author: provenance.author,
          reason: provenance.reason,
          basis: provenance.basis,
          undoesRevision: provenance.undoesRevision,
        });
        return "recorded" as const;
      });
    },
  };
}
