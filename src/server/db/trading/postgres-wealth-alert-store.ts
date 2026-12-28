import "server-only";

import { inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { WealthAlertStore } from "@/modules/wealth/application/wealth-alert-delivery";

import * as schema from "./schema";

const alerts = schema.wealthAlerts;

export function createPostgresWealthAlertStore(
  database: PostgresJsDatabase<typeof schema>,
): WealthAlertStore {
  return {
    async claim(rows, now) {
      const inserted = await database
        .insert(alerts)
        .values(
          rows.map(({ keyHash, kind }) => ({
            keyHash,
            kind,
            notifiedAt: new Date(now),
          })),
        )
        .onConflictDoNothing()
        .returning({ keyHash: alerts.keyHash });
      return inserted.map(({ keyHash }) => keyHash);
    },
    async release(keyHashes) {
      await database
        .delete(alerts)
        .where(inArray(alerts.keyHash, [...keyHashes]));
    },
  };
}
