import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { RuntimeLockedError } from "@/modules/configuration/domain/runtime-lock";
import { readDataVersions } from "@/server/db/postgres-data-versions";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { runtimeDatabaseBytesRead } from "@/server/db/transfer-meter";

import {
  createVersionedReadCache,
  type VersionedReadCache,
} from "./versioned-read-cache";

/** El tope de la caché (owner, 2026-12-04; ADR 0090). */
export const READ_CACHE_MAX_BYTES = 256 * 1024 * 1024;

/**
 * Lo que ocupa en memoria una lectura, estimado desde lo que bajó: un valor
 * de texto del protocolo pesa unas tres veces más como objetos de JS. Con
 * requests superpuestos la cuenta se mezcla; alcanza para acotar la memoria.
 */
const MEMORY_PER_WIRE_BYTE = 3;

const globalForReadCache = globalThis as typeof globalThis & {
  financePortalReadCache?: VersionedReadCache;
};

/**
 * La caché de lectura de este proceso (`F10-11`, ADR 0090). Sólo existe en
 * modo `personal`: los decoradores la piden dentro de la raíz de composición
 * personal, y un runtime trabado se niega antes de abrir la base.
 */
export function getRuntimeReadCache(): VersionedReadCache {
  const mode = getConfigHealth(process.env).mode;
  if (mode !== "personal") throw new RuntimeLockedError("read-cache");
  if (globalForReadCache.financePortalReadCache)
    return globalForReadCache.financePortalReadCache;

  const cache = createVersionedReadCache({
    maxBytes: READ_CACHE_MAX_BYTES,
    readVersions: (tables) => readDataVersions(getRuntimeDatabase(), tables),
    async measure(load) {
      const before = runtimeDatabaseBytesRead();
      const value = await load();
      const wire = Math.max(0, runtimeDatabaseBytesRead() - before);
      return { value, bytes: wire * MEMORY_PER_WIRE_BYTE };
    },
    onEvent(event) {
      // Sólo los faltantes: un acierto no baja nada y sería ruido.
      if (event.outcome === "miss")
        console.info(
          `read-cache miss dataset=${event.dataset} bytes=${Math.round(event.bytes / MEMORY_PER_WIRE_BYTE)}`,
        );
    },
  });
  globalForReadCache.financePortalReadCache = cache;
  return cache;
}
