import "server-only";

import { desc, eq, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { SavingsStore } from "@/modules/savings/application/savings-store";
import { savingsPortfolioReadingSchema } from "@/modules/savings/domain/savings-reading";

import * as schema from "./schema";

const snapshots = schema.savingsSnapshots;

export function createPostgresSavingsStore(
  database: PostgresJsDatabase<typeof schema>,
): SavingsStore {
  return {
    record: ({ accountKey, reading, recordedAt }) =>
      database.transaction(async (transaction) => {
        // Dos envíos a la vez deciden de a uno, también si la tabla está vacía.
        await transaction.execute(
          sql`select pg_advisory_xact_lock(hashtext('savings_snapshots'))`,
        );
        const other = await transaction
          .select({ on: snapshots.on })
          .from(snapshots)
          .where(ne(snapshots.accountKey, accountKey))
          .limit(1);
        if (other.length > 0) return "other_account";
        const [stored] = await transaction
          .select({ capturedAt: snapshots.capturedAt })
          .from(snapshots)
          .where(eq(snapshots.on, reading.on));
        const capturedAt = new Date(reading.capturedAt);
        const age = stored === undefined ? 1 : +capturedAt - +stored.capturedAt;
        if (age === 0) return "unchanged";
        if (age < 0) return "older";
        const values = {
          accountKey,
          capturedAt,
          recordedAt: new Date(recordedAt),
          reading,
        };
        await transaction
          .insert(snapshots)
          .values({ on: reading.on, ...values })
          .onConflictDoUpdate({ target: snapshots.on, set: values });
        return "recorded";
      }),
    async latest() {
      const [row] = await database
        .select({ reading: snapshots.reading })
        .from(snapshots)
        .orderBy(desc(snapshots.on))
        .limit(1);
      return row === undefined
        ? null
        : savingsPortfolioReadingSchema.parse(row.reading);
    },
  };
}
