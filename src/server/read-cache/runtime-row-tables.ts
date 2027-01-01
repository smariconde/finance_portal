import "server-only";

import { createPostgresRowCheckpointStore } from "@/server/db/postgres-row-checkpoint-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

import {
  createCachedRowTables,
  type CachedRowTables,
} from "./cached-row-tables";
import { createRealEstateRowReads } from "./real-estate-row-reads";
import { getRuntimeReadCache } from "./runtime-read-cache";

let tables: CachedRowTables | undefined;
let reads: ReturnType<typeof createRealEstateRowReads> | undefined;

const logError = (error: unknown) =>
  // Sólo el tipo: el mensaje puede traer un host, un puerto o SQL (`TM-02`).
  console.error(
    "read checkpoint failed",
    error instanceof Error ? error.name : typeof error,
  );

/** Un runtime trabado se niega en `getRuntimeReadCache`, antes de abrir la base. */
function getRuntimeRowTables(): CachedRowTables {
  const cache = getRuntimeReadCache();
  tables ??= createCachedRowTables({
    cache,
    checkpoints: createPostgresRowCheckpointStore(getRuntimeDatabase()),
    onCheckpointError: logError,
  });
  return tables;
}

export function getRealEstateRowReads() {
  reads ??= createRealEstateRowReads(
    getRuntimeDatabase(),
    getRuntimeRowTables(),
  );
  return reads;
}

/**
 * Después de una evaluación, que acaba de leer todo: la próxima instancia
 * arranca de acá. Nunca tira: sin copia nueva, sólo baja más.
 */
export async function saveReadCheckpoints(): Promise<void> {
  try {
    const saved = await getRuntimeRowTables().saveCheckpoints();
    if (saved.length > 0)
      console.info(`read-cache checkpoint saved=${saved.join(",")}`);
  } catch (error) {
    logError(error);
  }
}
