import "server-only";

import { isNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  ProjectionRevision,
  WealthProjectionStore,
} from "@/modules/wealth/application/wealth-projection-store";
import {
  sameProjection,
  wealthProjectionSchema,
} from "@/modules/wealth/domain/wealth-projection";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
const projections = schema.wealthProjections;

const toRevision = (
  row: typeof projections.$inferSelect,
): ProjectionRevision => ({
  revision: row.revision,
  version: row.version,
  plan: wealthProjectionSchema.parse(row.projection),
  recordedAt: row.recordedAt.toISOString(),
});

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

/** La proyección en la base de trading: una transacción corta sobre la vigente. */
export function createPostgresWealthProjectionStore(
  database: Database,
): WealthProjectionStore {
  return {
    async readCurrent() {
      const [row] = await database
        .select()
        .from(projections)
        .where(isNull(projections.supersededAt));
      return row === undefined ? null : toRevision(row);
    },
    async save({ baseRevision, plan, version, recordedAt }) {
      try {
        return await database.transaction(async (transaction) => {
          // Tomada: quien espera ya no la encuentra vigente y da conflicto.
          const [row] = await transaction
            .select()
            .from(projections)
            .where(isNull(projections.supersededAt))
            .for("update");
          const current = row === undefined ? null : toRevision(row);
          if ((current?.revision ?? null) !== baseRevision) {
            return { state: "conflict" };
          }
          if (current !== null && sameProjection(current.plan, plan)) {
            return { state: "unchanged", revision: current.revision };
          }
          const at = new Date(recordedAt);
          const instant =
            row !== undefined && at < row.recordedAt ? row.recordedAt : at;
          await transaction
            .update(projections)
            .set({ supersededAt: instant })
            .where(isNull(projections.supersededAt));
          const revision = (current?.revision ?? 0) + 1;
          await transaction.insert(projections).values({
            revision,
            version,
            projection: plan,
            recordedAt: instant,
          });
          return { state: "saved", revision };
        });
      } catch (error) {
        if (isUniqueViolation(error)) return { state: "conflict" };
        throw error;
      }
    },
  };
}
