import type { DataVersionedTable } from "@/server/db/data-versioned-tables";

import {
  applyRowDiff,
  knownRowsOf,
  type RowSource,
  type RowTable,
} from "./row-diff";
import type { VersionedReadCache } from "./versioned-read-cache";

/**
 * Las tablas leídas por huella, cada una una vez por proceso (`F15-29`, ADR
 * 0090, sección 14). Con las filas en memoria se pide la diferencia; sin
 * ellas —una instancia nueva—, se baja la copia comprimida que dejó la última
 * evaluación y la diferencia contra ella. La copia nunca decide un valor: una
 * vieja sólo agranda la diferencia.
 */
export type RowCheckpointStore = {
  /** La copia de esa fuente, o `null` si no hay o es de otra forma. */
  readonly read: (source: {
    readonly name: string;
    readonly shape: string;
  }) => Promise<RowTable<unknown> | null>;
  readonly save: (
    source: { readonly name: string; readonly shape: string },
    table: RowTable<unknown>,
  ) => Promise<void>;
};

/** Con menos cambios que esto, la diferencia cuesta menos que otra copia. */
export const CHECKPOINT_MIN_CHANGED_ROWS = 100;
export const CHECKPOINT_MIN_CHANGED_SHARE = 0.05;

export type CachedRowTables = {
  readonly read: <Row>(
    source: RowSource<Row>,
    table: DataVersionedTable,
  ) => Promise<RowTable<Row>>;
  /** Renueva las copias que quedaron lejos; devuelve cuáles guardó. */
  readonly saveCheckpoints: () => Promise<readonly string[]>;
};

export function createCachedRowTables(dependencies: {
  readonly cache: VersionedReadCache;
  readonly checkpoints: RowCheckpointStore;
  /** Una copia que no se lee o no se guarda sólo cuesta bytes. */
  readonly onCheckpointError: (error: unknown) => void;
}): CachedRowTables {
  const { cache, checkpoints, onCheckpointError } = dependencies;
  /** Filas distintas de la copia guardada, por fuente leída en este proceso. */
  const drift = new Map<string, number>();
  const readers = new Map<string, () => Promise<RowTable<unknown>>>();
  const shapes = new Map<string, string>();

  const readCheckpoint = async <Row>(
    source: RowSource<Row>,
  ): Promise<RowTable<Row> | null> => {
    try {
      const stored = await checkpoints.read(source);
      if (stored === null) return null;
      return new Map(
        [...stored].map(([key, { digest, row }]) => [
          key,
          { digest, row: source.revive(row) },
        ]),
      );
    } catch (error) {
      onCheckpointError(error);
      return null;
    }
  };

  const read = <Row>(
    source: RowSource<Row>,
    table: DataVersionedTable,
  ): Promise<RowTable<Row>> => {
    shapes.set(source.name, source.shape);
    readers.set(source.name, () => read(source, table));
    const advance = async (previous: RowTable<Row>, since: number) => {
      const diff = await source.read(knownRowsOf(previous));
      drift.set(source.name, since + diff.changed.length + diff.removed.length);
      return applyRowDiff(previous, diff);
    };
    return cache.read<RowTable<Row>>({
      dataset: `rows.${source.name}`,
      params: source.shape,
      tables: [table],
      load: async () => {
        const checkpoint = await readCheckpoint(source);
        return checkpoint === null
          ? advance(new Map(), Number.POSITIVE_INFINITY)
          : advance(checkpoint, 0);
      },
      refresh: (previous) =>
        advance(previous, drift.get(source.name) ?? Number.POSITIVE_INFINITY),
    });
  };

  return {
    read,
    async saveCheckpoints() {
      const saved: string[] = [];
      for (const [name, readTable] of readers) {
        const table = await readTable();
        const changed = drift.get(name) ?? Number.POSITIVE_INFINITY;
        const enough = Math.max(
          CHECKPOINT_MIN_CHANGED_ROWS,
          table.size * CHECKPOINT_MIN_CHANGED_SHARE,
        );
        if (table.size === 0 || changed < enough) continue;
        try {
          await checkpoints.save({ name, shape: shapes.get(name)! }, table);
          drift.set(name, 0);
          saved.push(name);
        } catch (error) {
          onCheckpointError(error);
        }
      }
      return saved;
    },
  };
}
