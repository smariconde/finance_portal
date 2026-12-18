/**
 * Lectura por diferencia de una tabla de filas que sólo crecen (`F15-05`,
 * [ADR 0090](../../../docs/architecture/adr/0090-database-transfer-budget.md)).
 *
 * Sirve para tablas donde una fila, una vez escrita, nunca se borra y sólo
 * puede cambiar una vez su `superseded_at`, de nulo a una fecha: cierres de
 * precios, eventos, patas del CCL, observaciones del BCRA y de los
 * indicadores. Cada fila pertenece a una **partición** (una serie, una pata,
 * una security) y tiene una fecha (`at`).
 *
 * Para cada partición, las filas guardadas son exactamente las de fecha
 * `<= m`, con `m` la última guardada. Si en la base, en un mismo snapshot,
 * las filas de fecha `<= m` son tantas como antes y tienen tantas revisiones
 * cerradas como antes, son las mismas: no se borra, no se edita, y una
 * revisión nueva o un cierre nuevo mueven alguna de las dos cuentas. Entonces
 * alcanza con traer las de fecha `> m`. Si una cuenta difiere —un punto viejo
 * revisado, un historial completado hacia atrás— esa partición se relee
 * entera. Nunca se arma un valor que la lectura entera no daría.
 */

export type TailCount = {
  readonly rows: number;
  readonly superseded: number;
};

export type TailShape<Row> = {
  readonly partitionOf: (row: Row) => string;
  /** Fecha ISO (`aaaa-mm-dd`): se compara como texto. */
  readonly atOf: (row: Row) => string;
  readonly isSuperseded: (row: Row) => boolean;
  /** El orden de la lectura entera. */
  readonly compare: (left: Row, right: Row) => number;
};

/** Hasta qué fecha llega lo guardado de una partición; `null` si no hay nada. */
export type TailCursor = {
  readonly partition: string;
  readonly after: string | null;
};

export type TailRead<Row> = {
  /**
   * Por partición, las filas de fecha `<= after` en la base; una partición
   * sin filas puede faltar (cuenta cero).
   */
  readonly counts: ReadonlyMap<string, TailCount>;
  /** Las filas de fecha `> after` (todas, con `after` nulo). */
  readonly tail: readonly Row[];
};

export type TailSource<Row> = {
  /** Cuentas y cola en **un** snapshot. */
  readonly readTail: (cursors: readonly TailCursor[]) => Promise<TailRead<Row>>;
  /** Las particiones enteras, en el orden de la lectura entera. */
  readonly readPartitions: (
    partitions: readonly string[],
  ) => Promise<readonly Row[]>;
};

const ZERO: TailCount = { rows: 0, superseded: 0 };

/** Lo que se sabe de lo guardado: la última fecha y las cuentas hasta ella. */
export function tailCursorsOf<Row>(
  previous: readonly Row[],
  partitions: readonly string[],
  shape: TailShape<Row>,
): { cursors: TailCursor[]; expected: Map<string, TailCount> } {
  const last = new Map<string, string>();
  const expected = new Map<string, TailCount>();
  for (const row of previous) {
    const partition = shape.partitionOf(row);
    const at = shape.atOf(row);
    const seen = last.get(partition);
    if (seen === undefined || at > seen) last.set(partition, at);
    const count = expected.get(partition) ?? ZERO;
    expected.set(partition, {
      rows: count.rows + 1,
      superseded: count.superseded + (shape.isSuperseded(row) ? 1 : 0),
    });
  }
  const cursors = [...new Set(partitions)].map((partition) => ({
    partition,
    after: last.get(partition) ?? null,
  }));
  return { cursors, expected };
}

/**
 * El valor nuevo: lo guardado de cada partición que sigue igual más su cola,
 * y las que cambiaron leídas enteras, en el orden de la lectura entera.
 */
export async function refreshByTail<Row>(input: {
  readonly previous: readonly Row[];
  readonly partitions: readonly string[];
  readonly shape: TailShape<Row>;
  readonly source: TailSource<Row>;
}): Promise<Row[]> {
  const { previous, partitions, shape, source } = input;
  const { cursors, expected } = tailCursorsOf(previous, partitions, shape);
  const read = await source.readTail(cursors);
  const stale = cursors
    .map((cursor) => cursor.partition)
    .filter((partition) => {
      const before = expected.get(partition) ?? ZERO;
      const now = read.counts.get(partition) ?? ZERO;
      return before.rows !== now.rows || before.superseded !== now.superseded;
    });
  const staleSet = new Set(stale);
  const wanted = new Set(cursors.map((cursor) => cursor.partition));
  const keep = (row: Row) => {
    const partition = shape.partitionOf(row);
    return wanted.has(partition) && !staleSet.has(partition);
  };
  const reloaded = stale.length === 0 ? [] : await source.readPartitions(stale);
  return [
    ...previous.filter(keep),
    ...read.tail.filter(keep),
    ...reloaded,
  ].sort(shape.compare);
}
