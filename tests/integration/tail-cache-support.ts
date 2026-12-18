import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { readDataVersions } from "@/server/db/postgres-data-versions";
import type * as schema from "@/server/db/schema";
import { createVersionedReadCache } from "@/server/read-cache/versioned-read-cache";

/**
 * Una caché de prueba sobre la base de integración que anota qué hizo cada
 * lectura (`hit`, `miss`, `delta`): la lectura por diferencia (`F15-05`) se
 * compara siempre con el repositorio directo.
 */
export function tailTestCache(database: PostgresJsDatabase<typeof schema>) {
  const outcomes: string[] = [];
  const cache = createVersionedReadCache({
    maxBytes: 64 * 1024 * 1024,
    readVersions: (tables) => readDataVersions(database as never, tables),
    measure: async (load) => ({ value: await load(), bytes: 1 }),
    onEvent: (event) => outcomes.push(event.outcome),
  });
  return { cache, outcomes };
}
