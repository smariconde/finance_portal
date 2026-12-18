import "server-only";

import { and, desc, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { AlertDeliveryStore } from "@/modules/real-estate/application/real-estate-alert-delivery";
import type { AlertSnapshot } from "@/modules/real-estate/domain/real-estate-alerts";

import type { getRuntimeDatabase } from "./runtime-client";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

const BASELINE_STATUSES = ["baseline", "empty", "sent"] as const;

/** Las entregas de alertas de inmuebles (`F15-04`, ADR 0092). */
export function createPostgresAlertDeliveryStore(
  database: ReturnType<typeof getRuntimeDatabase> | Database,
): AlertDeliveryStore {
  const db = database as Database;
  const table = schema.reAlertDeliveries;

  return {
    async readBaseline() {
      const [row] = await db
        .select({ runId: table.runId, snapshot: table.snapshot })
        .from(table)
        .where(
          and(
            inArray(table.status, [...BASELINE_STATUSES]),
            isNotNull(table.snapshot),
          ),
        )
        .orderBy(desc(table.recordedAt))
        .limit(1);
      return row === undefined
        ? null
        : { runId: row.runId, snapshot: row.snapshot as AlertSnapshot };
    },

    async hasDelivery(runId) {
      const [row] = await db
        .select({ runId: table.runId })
        .from(table)
        .where(sql`${table.runId} = ${runId}`)
        .limit(1);
      return row !== undefined;
    },

    async record(delivery) {
      return db.transaction(async (tx) => {
        const inserted = await tx
          .insert(table)
          .values({
            runId: delivery.runId,
            ruleVersion: delivery.ruleVersion,
            evaluatedAt: new Date(delivery.evaluatedAt),
            status: delivery.status,
            baselineRunId: delivery.baselineRunId,
            lineCount: delivery.lineCount,
            snapshot: delivery.snapshot,
            messageSha256: delivery.messageSha256,
            failure: delivery.failure,
            recordedAt: new Date(delivery.recordedAt),
          })
          .onConflictDoNothing({ target: table.runId })
          .returning({ runId: table.runId });
        if (inserted.length === 0) return false;
        // Sólo la última base se lee: el estado de las anteriores no se guarda.
        if (delivery.snapshot !== null)
          await tx
            .update(table)
            .set({ snapshot: null })
            .where(
              and(ne(table.runId, delivery.runId), isNotNull(table.snapshot)),
            );
        return true;
      });
    },
  };
}
