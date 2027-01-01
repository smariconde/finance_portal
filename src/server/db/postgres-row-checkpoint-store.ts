import "server-only";

import { promisify } from "node:util";
import { brotliCompress, brotliDecompress, constants } from "node:zlib";

import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { RowCheckpointStore } from "@/server/read-cache/cached-row-tables";

import * as schema from "./schema";

/** Al máximo tarda varios segundos para ahorrar un 10 % más. */
const QUALITY = 6;
const compress = promisify(brotliCompress);
const decompress = promisify(brotliDecompress);

/**
 * La copia comprimida de cada tabla leída por huella (`F15-29`, migración
 * `0095`). Es una caché en la base, no un dato: se puede borrar entera y la
 * próxima evaluación la rehace.
 */
export function createPostgresRowCheckpointStore(
  db: PostgresJsDatabase<typeof schema>,
): RowCheckpointStore {
  const checkpoints = schema.readCheckpoints;
  return {
    async read({ name, shape }) {
      const [stored] = await db
        .select({ payload: checkpoints.payloadBrotli })
        .from(checkpoints)
        .where(and(eq(checkpoints.source, name), eq(checkpoints.shape, shape)))
        .limit(1);
      if (stored === undefined) return null;
      const json = await decompress(Buffer.from(stored.payload, "base64"));
      const entries = JSON.parse(json.toString("utf8")) as [
        string,
        string,
        unknown,
      ][];
      return new Map(
        entries.map(([key, digest, row]) => [key, { digest, row }]),
      );
    },
    async save({ name, shape }, table) {
      const json = JSON.stringify(
        [...table].map(([key, { digest, row }]) => [key, digest, row]),
      );
      const payload = (
        await compress(Buffer.from(json, "utf8"), {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: QUALITY,
            [constants.BROTLI_PARAM_LGWIN]: 24,
          },
        })
      ).toString("base64");
      const values = {
        shape,
        rowCount: table.size,
        payloadBrotli: payload,
        savedAt: new Date(),
      };
      await db
        .insert(checkpoints)
        .values({ source: name, ...values })
        .onConflictDoUpdate({
          target: checkpoints.source,
          set: {
            shape: sql`excluded.shape`,
            rowCount: sql`excluded.row_count`,
            payloadBrotli: sql`excluded.payload_brotli`,
            savedAt: sql`excluded.saved_at`,
          },
        });
    },
  };
}
