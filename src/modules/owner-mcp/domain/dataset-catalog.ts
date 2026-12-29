/**
 * El catálogo de datos del MCP del owner (`owner-mcp-datasets-1.0.0`,
 * [ADR 0091](../../../../docs/architecture/adr/0091-owner-assistant-mcp-engine.md),
 * sección 2; `1.1.0` en `F14-03` suma trades, ideas, matrices, Argentina y
 * agenda; `1.2.0` en `F15-15`, la dirección de cada casa y
 * `property_comparables`; `1.4.0` en `F15-17`, los pares de la zona; `1.5.0` en
 * `F16-10`, el patrimonio familiar y la renta fija; `1.7.0` en `F17-02`, los
 * ahorros personales). Cada dataset declara qué es una fila, sus campos con unidad y
 * decimales, qué se puede filtrar, agrupar y sumar, de qué fuentes sale cada
 * campo y qué clase de dato es. `query_data` sólo acepta lo que está acá: nunca
 * SQL ni un nombre que el catálogo no declare (`TM-07`).
 */
export const OWNER_MCP_DATASETS_VERSION = "owner-mcp-datasets-1.8.0";

/** Qué clase de dato es un campo. */
export const DATA_KINDS = [
  /** Lo publicó la fuente. */
  "reported",
  /** Lo calculó el portal con datos publicados. */
  "computed",
  /** Sale de un modelo o del consenso. */
  "estimate",
  /** Es un supuesto del portal o del owner. */
  "assumption",
] as const;
export type DataKind = (typeof DATA_KINDS)[number];

export const FIELD_TYPES = [
  "text",
  "enum",
  "decimal",
  "integer",
  "date",
  "boolean",
  "ref",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type FieldSpec = {
  readonly name: string;
  readonly type: FieldType;
  readonly description: string;
  /** `USD`, `ratio`, `%`, `días`… o `currency:<campo>` si la da otra columna. */
  readonly unit: string | null;
  /** Decimales con que sale un `decimal`; los cálculos usan el valor entero. */
  readonly decimals?: number;
  readonly kind: DataKind;
  readonly sources: readonly string[];
  readonly filterable: boolean;
  readonly groupable: boolean;
  /** Se puede sumar: un monto o un conteo, nunca un precio o una tasa. */
  readonly summable: boolean;
  /** Los valores posibles de un `enum`. */
  readonly values?: readonly string[];
};

export type DatasetSpec = {
  readonly name: string;
  /** Qué es una fila, en una frase. */
  readonly rowIs: string;
  readonly description: string;
  readonly fields: readonly FieldSpec[];
  /** Los campos que salen si el pedido no elige. */
  readonly defaultFields: readonly string[];
  /** Filtros sin los cuales no se lee: cuidan la transferencia (ADR 0090). */
  readonly requiredFilters: readonly string[];
  readonly defaultOrder: {
    readonly field: string;
    readonly direction: "asc" | "desc";
  };
  /** El tema de `get_guide` que lo explica. */
  readonly guide: string;
};

/** Una celda: los montos ya como `number`; el texto decimal sale al formatear. */
export type Cell = string | number | boolean | null;
export type Row = Readonly<Record<string, Cell>>;

export function fieldOf(
  dataset: DatasetSpec,
  name: string,
): FieldSpec | undefined {
  return dataset.fields.find((field) => field.name === name);
}

export const NUMERIC_TYPES: ReadonlySet<FieldType> = new Set([
  "decimal",
  "integer",
]);

/**
 * Una celda como sale en la respuesta: un `decimal` en texto con los decimales
 * declarados, para que `15.23098801147837879919685673514078` no viaje entero.
 */
export function formatCell(field: FieldSpec, value: Cell): Cell {
  if (value === null) return null;
  if (field.type === "decimal" && typeof value === "number") {
    return Number.isFinite(value) ? value.toFixed(field.decimals ?? 2) : null;
  }
  return value;
}

/** Un `decimal` guardado como texto, o `null` si no es un número finito. */
export function decimalCell(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

/** Un campo filtrable por omisión; agrupar y sumar se declaran. */
export function datasetField(
  spec: Omit<FieldSpec, "filterable" | "groupable" | "summable"> &
    Partial<Pick<FieldSpec, "filterable" | "groupable" | "summable">>,
): FieldSpec {
  return { filterable: true, groupable: false, summable: false, ...spec };
}
