import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { RuntimeLockedError } from "@/modules/configuration/domain/runtime-lock";
import { readDataVersions } from "@/server/db/postgres-data-versions";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

import {
  createVersionedReadCache,
  estimateRetainedBytes,
  type VersionedReadCache,
} from "./versioned-read-cache";

/** El tope de la caché (owner, 2026-12-04; ADR 0090). */
export const READ_CACHE_MAX_BYTES = 256 * 1024 * 1024;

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
    // La memoria se estima por el valor: lo que bajó el socket mientras
    // cargaba incluye las cargas en paralelo (`F15-05`). El log de cada
    // request sigue diciendo lo que bajó.
    async measure(load) {
      const value = await load();
      return { value, bytes: estimateRetainedBytes(value) };
    },
    onEvent(event) {
      // Sólo lo que bajó: un acierto no baja nada y sería ruido. Una
      // diferencia (`F15-05`) baja sólo las filas nuevas.
      if (event.outcome === "miss" || event.outcome === "delta")
        console.info(
          `read-cache ${event.outcome} dataset=${event.dataset} memory=${event.bytes}`,
        );
    },
  });
  globalForReadCache.financePortalReadCache = cache;
  return cache;
}
