import "server-only";

import { sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { computeContentHash } from "@/modules/ingestion/domain/content-hash";
import type { RowDiff, RowSource } from "@/server/read-cache/row-diff";

import type * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/** La huella de una fila entera, calculada por PostgreSQL. */
export const rowDigest = (table: PgTable) =>
  sql<string>`hashtextextended(${table}::text, 0)::text`.as("digest");

export const rowKey = (key: SQL) => sql<string>`${key}`.as("key");

/**
 * Una fuente de filas sobre una subconsulta con sus columnas, `key` y `digest`
 * (`F15-29`, ADR 0090). La unión completa contra las claves conocidas da en una
 * sola consulta lo nuevo, lo cambiado y lo que ya no está.
 */
export function createPostgresRowSource<Row>(
  db: Database,
  input: {
    readonly name: string;
    /** Una subconsulta de Drizzle (`.as("latest")`). */
    readonly latest: unknown;
    /** Las columnas de primer nivel que son `Date`: el resto pasa por JSON igual. */
    readonly dates: readonly (keyof Row & string)[];
  },
): RowSource<Row> {
  const latest = input.latest as Record<string, never> & {
    readonly _: { readonly selectedFields: Record<string, unknown> };
  };
  const fields = Object.fromEntries(
    Object.keys(latest._.selectedFields).map((name) => [name, latest[name]]),
  ) as Record<string, SQL>;
  const whole = () => db.select(fields).from(latest as never);
  const { sql: text, params } = whole().toSQL();

  return {
    name: input.name,
    shape: computeContentHash({ text, params }),
    async read(known) {
      const rows = (await (known.length === 0
        ? whole()
        : db
            .select({ ...fields, knownKey: sql<string | null>`known.k` })
            .from(latest as never)
            .fullJoin(
              sql`jsonb_to_recordset(${JSON.stringify(
                known.map(({ key, digest }) => ({ k: key, d: digest })),
              )}::text::jsonb) as known(k text, d text)`,
              sql`known.k = ${fields.key}`,
            )
            .where(
              sql`${fields.digest} is distinct from known.d`,
            ))) as unknown as (Record<string, unknown> & {
        readonly key: string | null;
        readonly digest: string;
        readonly knownKey?: string;
      })[];
      const changed: RowDiff<Row>["changed"][number][] = [];
      const removed: string[] = [];
      for (const { key, digest, knownKey, ...row } of rows)
        if (key === null) removed.push(knownKey!);
        else changed.push({ key, digest, row: row as Row });
      return { changed, removed };
    },
    revive(row) {
      const revived = { ...(row as Record<string, unknown>) };
      for (const name of input.dates) {
        const value = revived[name];
        if (typeof value === "string") revived[name] = new Date(value);
      }
      return revived as Row;
    },
  };
}
