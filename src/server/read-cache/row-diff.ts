/**
 * Lectura por huella (`F15-29`,
 * [ADR 0090](../../../docs/architecture/adr/0090-database-transfer-budget.md),
 * sección 14).
 *
 * Neon factura lo que la base **manda**, no lo que recibe. Quien ya tiene las
 * filas le manda su clave y su huella —un hash de la fila entera que calcula
 * PostgreSQL— y la base contesta sólo las filas que difieren y las claves que
 * ya no están. A diferencia de `tail-merge`, no supone que una tabla sólo
 * crezca: una fila editada cambia su huella, así que sirve también para los
 * avisos, que se tocan cada vez que el barrido los ve.
 */
export type KeyedRow<Row> = { readonly digest: string; readonly row: Row };

/** Las filas de una tabla por clave, ordenadas por clave. */
export type RowTable<Row> = ReadonlyMap<string, KeyedRow<Row>>;

export type KnownRow = { readonly key: string; readonly digest: string };

export type RowDiff<Row> = {
  readonly changed: readonly (KeyedRow<Row> & { readonly key: string })[];
  /** Claves mandadas que la base ya no tiene. */
  readonly removed: readonly string[];
};

export type RowSource<Row> = {
  /** El lugar en la caché y en la copia guardada: `listing-store.revisions`. */
  readonly name: string;
  /**
   * Qué columnas y qué regla producen estas filas. Una copia guardada con otra
   * forma no se usa: la huella es de la fila de la base y no vería que ahora
   * se le piden otras columnas.
   */
  readonly shape: string;
  /** En **una** consulta, o sea un solo snapshot. Sin conocidas, todas. */
  readonly read: (known: readonly KnownRow[]) => Promise<RowDiff<Row>>;
  /** Rehace una fila que pasó por JSON: las fechas vuelven a ser `Date`. */
  readonly revive: (row: unknown) => Row;
};

export function knownRowsOf(table: RowTable<unknown>): KnownRow[] {
  return [...table].map(([key, { digest }]) => ({ key, digest }));
}

const byKey = (
  left: readonly [string, unknown],
  right: readonly [string, unknown],
) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);

/** La tabla nueva. Las filas que no cambiaron son los mismos objetos. */
export function applyRowDiff<Row>(
  previous: RowTable<Row>,
  diff: RowDiff<Row>,
): RowTable<Row> {
  const next = new Map(previous);
  for (const key of diff.removed) next.delete(key);
  for (const { key, digest, row } of diff.changed)
    next.set(key, { digest, row });
  return new Map([...next].sort(byKey));
}

/** Las filas en orden de clave. */
export function rowsOf<Row>(table: RowTable<Row>): Row[] {
  return [...table.values()].map(({ row }) => row);
}

export async function readWholeTable<Row>(
  source: RowSource<Row>,
): Promise<RowTable<Row>> {
  return applyRowDiff(new Map(), await source.read([]));
}
