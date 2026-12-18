import "server-only";

import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  TransferAlert,
  TransferStore,
} from "@/modules/database-transfer/application/transfer-store";
import type { TransferAlertThreshold } from "@/modules/database-transfer/domain/transfer-month";

import type { getRuntimeDatabase } from "./runtime-client";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/** `[primer día, primer día del mes siguiente)` de `aaaa-mm`. */
function monthBounds(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const next = new Date(Date.UTC(year, monthNumber, 1))
    .toISOString()
    .slice(0, 10);
  return { from: `${month}-01`, to: next };
}

/** La transferencia de la base por día y sus avisos (`F15-05`, ADR 0090). */
export function createPostgresTransferStore(
  database: ReturnType<typeof getRuntimeDatabase> | Database,
): TransferStore {
  const db = database as Database;
  const days = schema.databaseTransferDays;
  const alerts = schema.databaseTransferAlerts;

  return {
    async add({ day, scope, bytes, at }) {
      const { from, to } = monthBounds(day.slice(0, 7));
      // Una sola ida y vuelta: suma al día y devuelve el mes. El SELECT
      // externo ve la tabla antes del upsert, así que suma los otros días y
      // le agrega lo que el upsert dejó en éste.
      const rows = await db.execute<{ month_bytes: string }>(sql`
        with upserted as (
          insert into ${days} (day, scope, bytes, requests, updated_at)
          values (${day}, ${scope}, ${bytes}, 1, ${at})
          on conflict (day, scope) do update set
            bytes = ${days}.bytes + excluded.bytes,
            requests = ${days}.requests + 1,
            updated_at = excluded.updated_at
          returning bytes
        )
        select (
          coalesce((
            select sum(bytes) from ${days}
            where scope = ${scope} and day >= ${from} and day < ${to} and day <> ${day}
          ), 0) + (select bytes from upserted)
        )::text as month_bytes
      `);
      return Number(rows[0]?.month_bytes ?? 0);
    },
    async dayBytes(day, scope) {
      const [row] = await db
        .select({ bytes: days.bytes })
        .from(days)
        .where(and(eq(days.day, day), eq(days.scope, scope)));
      return row?.bytes ?? 0;
    },
    async firstDay(scope) {
      const [row] = await db
        .select({ day: sql<string | null>`min(${days.day})::text` })
        .from(days)
        .where(eq(days.scope, scope));
      return row?.day ?? null;
    },
    async readDays(month, scope) {
      const { from, to } = monthBounds(month);
      return db
        .select({ day: days.day, bytes: days.bytes, requests: days.requests })
        .from(days)
        .where(
          and(eq(days.scope, scope), gte(days.day, from), lt(days.day, to)),
        )
        .orderBy(asc(days.day));
    },
    async readAlerts(month) {
      const rows = await db
        .select()
        .from(alerts)
        .where(eq(alerts.month, month))
        .orderBy(asc(alerts.thresholdPct));
      return rows.map((row): TransferAlert => ({
        ...row,
        thresholdPct: row.thresholdPct as TransferAlertThreshold,
        status: row.status as TransferAlert["status"],
        recordedAt: row.recordedAt.toISOString(),
      }));
    },
    async claimAlert({ month, thresholdPct, monthBytes, at, retryAfterMs }) {
      const retryBefore = new Date(Date.parse(at) - retryAfterMs).toISOString();
      const recordedAt = new Date(at);
      const claimed = await db
        .insert(alerts)
        .values({
          month,
          thresholdPct,
          monthBytes,
          status: "claimed",
          failure: null,
          recordedAt,
        })
        .onConflictDoUpdate({
          target: [alerts.month, alerts.thresholdPct],
          set: {
            monthBytes,
            status: "claimed",
            failure: null,
            recordedAt,
          },
          setWhere: sql`${alerts.status} <> 'sent' and ${alerts.recordedAt} <= ${retryBefore}`,
        })
        .returning({ month: alerts.month });
      return claimed.length === 1;
    },
    async settleAlert({ month, thresholdPct, status, failure, at }) {
      await db
        .update(alerts)
        .set({ status, failure, recordedAt: new Date(at) })
        .where(
          and(
            eq(alerts.month, month),
            eq(alerts.thresholdPct, thresholdPct),
            eq(alerts.status, "claimed"),
          ),
        );
    },
  };
}
