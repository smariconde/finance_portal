import "server-only";

import { asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { SavingsStore } from "@/modules/savings/application/savings-store";
import {
  mergeCoverage,
  mergeMovements,
} from "@/modules/savings/domain/movement-merge";
import { savingsMovementSchema } from "@/modules/savings/domain/savings-history";
import { savingsPortfolioReadingSchema } from "@/modules/savings/domain/savings-reading";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import * as schema from "./schema";

const snapshots = schema.savingsSnapshots;
const days = schema.savingsDays;
const movements = schema.savingsMovements;
const history = schema.savingsHistory;

type Database = PostgresJsDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Filas por sentencia: la primera lectura trae años de días. */
const BATCH = 500;
function* batches<T>(rows: readonly T[]): Generator<T[]> {
  for (let start = 0; start < rows.length; start += BATCH)
    yield rows.slice(start, start + BATCH);
}

export function createPostgresSavingsStore(database: Database): SavingsStore {
  /** De a un envío, también con las tablas vacías, y siempre de la misma cuenta. */
  const write = <T>(
    accountKey: string,
    work: (transaction: Transaction) => Promise<T>,
  ): Promise<T | "other_account"> =>
    database.transaction(async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext('savings_snapshots'))`,
      );
      for (const table of [snapshots, history]) {
        const other = await transaction
          .select({ key: table.accountKey })
          .from(table)
          .where(ne(table.accountKey, accountKey))
          .limit(1);
        if (other.length > 0) return "other_account";
      }
      return work(transaction);
    });

  return {
    record: ({ accountKey, reading, recordedAt }) =>
      write(accountKey, async (transaction) => {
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
    recordDays: ({ accountKey, days: read, recordedAt }) =>
      write(accountKey, async (transaction) => {
        await transaction
          .insert(history)
          .values({ accountKey })
          .onConflictDoNothing();
        const next = {
          valueUsd: sql`excluded.value_usd`,
          netUsd: sql`coalesce(excluded.net_usd, ${days.netUsd})`,
        };
        let changed = 0;
        for (const batch of batches(read)) {
          const rows = await transaction
            .insert(days)
            .values(
              batch.map((day) => ({
                ...day,
                recordedAt: new Date(recordedAt),
              })),
            )
            .onConflictDoUpdate({
              target: days.on,
              set: { ...next, recordedAt: sql`excluded.recorded_at` },
              setWhere: sql`(${days.valueUsd}, ${days.netUsd}) is distinct from (${next.valueUsd}, ${next.netUsd})`,
            })
            .returning({ on: days.on });
          changed += rows.length;
        }
        return changed > 0 ? "recorded" : "unchanged";
      }),
    recordMovements: ({ accountKey, window, recordedAt }) =>
      write(accountKey, async (transaction) => {
        const stored = await transaction.select().from(movements);
        const merge = mergeMovements(
          stored.map(({ key, movement, withdrawnAt }) => ({
            key,
            movement: savingsMovementSchema.parse(movement),
            withdrawn: withdrawnAt !== null,
          })),
          window,
        );
        if (!merge.ok) return "mass_change";
        const at = new Date(recordedAt);
        for (const batch of batches(merge.add))
          await transaction
            .insert(movements)
            .values(
              batch.map(({ key, movement }) => ({
                key,
                tradedOn: movement.tradedOn,
                movement,
                recordedAt: at,
              })),
            )
            .onConflictDoUpdate({
              target: movements.key,
              set: { withdrawnAt: null },
            });
        if (merge.withdraw.length > 0)
          await transaction
            .update(movements)
            .set({ withdrawnAt: at })
            .where(inArray(movements.key, [...merge.withdraw]));
        const [before] = await transaction.select().from(history);
        const covered = mergeCoverage(
          before?.movementsFrom && before.movementsTo
            ? { from: before.movementsFrom, to: before.movementsTo }
            : null,
          window,
          (day) => subtractDays(day, -1),
        );
        const readAt = new Date(window.capturedAt);
        const values = {
          movementsFrom: covered.from,
          movementsTo: covered.to,
          movementsReadAt:
            before?.movementsReadAt && before.movementsReadAt > readAt
              ? before.movementsReadAt
              : readAt,
        };
        await transaction
          .insert(history)
          .values({ accountKey, ...values })
          .onConflictDoUpdate({ target: history.accountKey, set: values });
        return merge.add.length + merge.withdraw.length > 0
          ? "recorded"
          : "unchanged";
      }),
    async readHistory() {
      const [closes, rows, [read]] = await Promise.all([
        database
          .select({
            on: days.on,
            valueUsd: days.valueUsd,
            netUsd: days.netUsd,
          })
          .from(days)
          .orderBy(asc(days.on)),
        database
          .select({ movement: movements.movement })
          .from(movements)
          .where(isNull(movements.withdrawnAt))
          .orderBy(desc(movements.tradedOn), asc(movements.key)),
        database.select().from(history),
      ]);
      return {
        days: closes,
        movements: rows.map(({ movement }) =>
          savingsMovementSchema.parse(movement),
        ),
        coverage:
          read?.movementsFrom && read.movementsTo && read.movementsReadAt
            ? {
                from: read.movementsFrom,
                to: read.movementsTo,
                readAt: read.movementsReadAt.toISOString(),
              }
            : null,
      };
    },
  };
}
