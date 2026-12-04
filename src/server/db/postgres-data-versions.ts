import "server-only";

import { inArray } from "drizzle-orm";

import type { DataVersionedTable } from "./data-versioned-tables";
import type { getRuntimeDatabase } from "./runtime-client";
import * as schema from "./schema";

type Database = ReturnType<typeof getRuntimeDatabase>;

/**
 * La versión de datos de cada tabla pedida (`F10-10`, ADR 0090). Una tabla
 * que nunca se escribió desde la migración no tiene fila: su versión es
 * `null`, que también es una versión (la caché la compara por igualdad).
 * Se lee **antes** que las filas: si una escritura cae en el medio, las
 * filas quedan bajo la versión vieja y el request siguiente relee.
 */
export async function readDataVersions(
  database: Database,
  tables: readonly DataVersionedTable[],
): Promise<ReadonlyMap<DataVersionedTable, number | null>> {
  const rows =
    tables.length === 0
      ? []
      : await database
          .select({
            tableName: schema.dataVersions.tableName,
            version: schema.dataVersions.version,
          })
          .from(schema.dataVersions)
          .where(inArray(schema.dataVersions.tableName, [...tables]));
  const byTable = new Map(rows.map((row) => [row.tableName, row.version]));
  return new Map(tables.map((table) => [table, byTable.get(table) ?? null]));
}
