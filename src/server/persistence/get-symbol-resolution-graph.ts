import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { RuntimeLockedError } from "@/modules/configuration/domain/runtime-lock";
import type { SymbolResolutionGraph } from "@/modules/trading/domain/position-context";
import {
  createPostgresSymbolResolutionReader,
  type SymbolResolutionReader,
} from "@/server/db/postgres-symbol-resolution-reader";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedSymbolResolutionReader } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let reader: SymbolResolutionReader | undefined;

/**
 * Lo del grafo que resuelve un símbolo, de la caché por versión (`F10-15`,
 * ADR 0090). Sólo en modo `personal`; un runtime trabado se niega antes de
 * abrir la base.
 */
export function readSymbolResolutionGraph(): Promise<SymbolResolutionGraph> {
  if (getConfigHealth(process.env).mode !== "personal")
    return Promise.reject(new RuntimeLockedError("identity"));
  reader ??= cachedSymbolResolutionReader(
    createPostgresSymbolResolutionReader(getRuntimeDatabase()),
    getRuntimeReadCache(),
  );
  return reader.readSymbolGraph();
}
