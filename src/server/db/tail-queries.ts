import "server-only";

import { and, eq, gt, gte, inArray, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { TailCount, TailCursor } from "@/server/read-cache/tail-merge";

import type * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
export type SnapshotReader = Parameters<
  Parameters<Database["transaction"]>[0]
>[0];

/**
 * Las consultas de una lectura por diferencia (`F15-05`, ADR 0090): cuentas
 * hasta la última fecha guardada de cada partición y las filas posteriores,
 * en **un** snapshot. La regla está en `tail-merge.ts`.
 */
export type TailColumns = {
  readonly table: PgTable;
  readonly partition: AnyPgColumn;
  readonly at: AnyPgColumn;
  /** `null` en una tabla sin revisiones: ninguna fila se cierra. */
  readonly superseded: AnyPgColumn | null;
  /** Fecha inicial inclusiva de la lectura, si la tiene (`fromOn`). */
  readonly from?: string;
};

const fromCondition = (columns: TailColumns): SQL | undefined =>
  columns.from === undefined ? undefined : gte(columns.at, columns.from);

/** Cuentas y cola ven las mismas filas: lectura repetible y de sólo lectura. */
export function inSnapshot<T>(
  database: Database,
  read: (tx: SnapshotReader) => Promise<T>,
): Promise<T> {
  return database.transaction(read, {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

/** Por partición, las filas de fecha `<= after` y cuántas están cerradas. */
export async function readTailCounts(
  tx: SnapshotReader,
  columns: TailColumns,
  cursors: readonly TailCursor[],
): Promise<Map<string, TailCount>> {
  const bounded = cursors.filter(
    (cursor): cursor is TailCursor & { after: string } => cursor.after !== null,
  );
  if (bounded.length === 0) return new Map();
  const afterOf = sql`case ${columns.partition} ${sql.join(
    bounded.map(
      (cursor) => sql`when ${cursor.partition} then ${cursor.after}::date`,
    ),
    sql` `,
  )} end`;
  const rows = await tx
    .select({
      partition: sql<string>`${columns.partition}::text`,
      rows: sql<number>`count(*)::int`,
      superseded:
        columns.superseded === null
          ? sql<number>`0`
          : sql<number>`count(${columns.superseded})::int`,
    })
    .from(columns.table)
    .where(
      and(
        inArray(
          columns.partition,
          bounded.map((cursor) => cursor.partition),
        ),
        sql`${columns.at} <= ${afterOf}`,
        fromCondition(columns),
      ),
    )
    .groupBy(columns.partition);
  return new Map(
    rows.map((row) => [
      row.partition,
      { rows: Number(row.rows), superseded: Number(row.superseded) },
    ]),
  );
}

/** Las filas de fecha `> after` de cada partición (todas con `after` nulo). */
export function tailCondition(
  columns: TailColumns,
  cursors: readonly TailCursor[],
): SQL {
  if (cursors.length === 0) return sql`false`;
  return and(
    or(
      ...cursors.map((cursor) =>
        cursor.after === null
          ? eq(columns.partition, cursor.partition)
          : and(
              eq(columns.partition, cursor.partition),
              gt(columns.at, cursor.after),
            ),
      ),
    ),
    fromCondition(columns),
  )!;
}
