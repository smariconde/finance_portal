import { createHash } from "node:crypto";

import { z } from "zod";

import {
  fieldOf,
  formatCell,
  NUMERIC_TYPES,
  type Cell,
  type DatasetSpec,
  type FieldSpec,
  type FieldType,
  type Row,
} from "./dataset-catalog";

/**
 * La consulta de `query_data` (`owner-mcp-query-1.0.0`, ADR 0091, sección 2):
 * un pedido cerrado que se evalúa en memoria sobre las filas que leen las
 * páginas. No hay texto que llegue a una base (`TM-07`), un dato que falta
 * nunca cuenta como cero y todo rechazo dice qué vale.
 *
 * `1.1.0` (`F14-03`): un promedio o un cuantil sale con dos decimales más que
 * su campo, y un resumen sobre filas de unidades distintas (`unit:<campo>`) es
 * `null` con `mixed_unit`, como el de monedas distintas. Con `groupBy`, cada
 * grupo trae `sharePct` (su parte de las filas filtradas) y el resultado
 * `matchedRows`, para que una proporción no se calcule a mano.
 */
export const OWNER_MCP_QUERY_VERSION = "owner-mcp-query-1.1.0";

export const QUERY_LIMITS = {
  fields: 20,
  filters: 8,
  groupBy: 2,
  summaries: 6,
  rows: 200,
  defaultRows: 25,
  inValues: 50,
} as const;

export const FILTER_OPERATORS = [
  "eq",
  "ne",
  "lt",
  "lte",
  "gt",
  "gte",
  "in",
  "contains",
  "starts_with",
  "is_null",
  "not_null",
] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export const SUMMARY_FUNCTIONS = [
  "count",
  "sum",
  "mean",
  "median",
  "min",
  "max",
  "p25",
  "p75",
] as const;
export type SummaryFunction = (typeof SUMMARY_FUNCTIONS)[number];

const OPERATORS_BY_TYPE: Readonly<
  Record<FieldType, readonly FilterOperator[]>
> = {
  text: ["eq", "ne", "in", "contains", "starts_with", "is_null", "not_null"],
  ref: ["eq", "ne", "in", "contains", "starts_with", "is_null", "not_null"],
  enum: ["eq", "ne", "in", "is_null", "not_null"],
  decimal: ["eq", "ne", "lt", "lte", "gt", "gte", "is_null", "not_null"],
  integer: ["eq", "ne", "lt", "lte", "gt", "gte", "in", "is_null", "not_null"],
  date: [
    "eq",
    "ne",
    "lt",
    "lte",
    "gt",
    "gte",
    "starts_with",
    "is_null",
    "not_null",
  ],
  boolean: ["eq", "ne", "is_null", "not_null"],
};

const fieldName = z.string().min(1).max(60);
const scalar = z.union([z.string().max(200), z.number().finite(), z.boolean()]);

export const queryFilterSchema = z.strictObject({
  field: fieldName,
  op: z.enum(FILTER_OPERATORS),
  value: z
    .union([
      scalar,
      z
        .array(z.union([z.string().max(200), z.number().finite()]))
        .min(1)
        .max(QUERY_LIMITS.inValues),
    ])
    .optional()
    .describe("Sin valor para is_null y not_null; una lista para in."),
});
export type QueryFilter = z.infer<typeof queryFilterSchema>;

export const querySummarySchema = z.strictObject({
  fn: z.enum(SUMMARY_FUNCTIONS),
  field: fieldName
    .optional()
    .describe("Sin campo, count cuenta filas; las demás piden uno numérico."),
});
export type QuerySummary = z.infer<typeof querySummarySchema>;

export const queryRequestSchema = z.strictObject({
  dataset: z.string().min(1).max(40).describe("Un dataset de get_guide."),
  fields: z
    .array(fieldName)
    .min(1)
    .max(QUERY_LIMITS.fields)
    .optional()
    .describe("Campos a devolver; sin ellos, los del dataset por defecto."),
  filters: z.array(queryFilterSchema).max(QUERY_LIMITS.filters).default([]),
  groupBy: z.array(fieldName).max(QUERY_LIMITS.groupBy).default([]),
  summaries: z
    .array(querySummarySchema)
    .max(QUERY_LIMITS.summaries)
    .default([]),
  orderBy: z
    .strictObject({
      field: z
        .string()
        .min(1)
        .max(80)
        .describe("Un campo, o con groupBy: count o un resumen como sum(pnl)."),
      direction: z.enum(["asc", "desc"]).default("asc"),
    })
    .optional(),
  limit: z
    .number()
    .int()
    .min(1)
    .max(QUERY_LIMITS.rows)
    .default(QUERY_LIMITS.defaultRows),
  cursor: z.string().min(1).max(400).optional(),
});
export type QueryRequest = z.output<typeof queryRequestSchema>;

export type QueryErrorCode =
  | "unknown_field"
  | "not_filterable"
  | "operator_not_allowed"
  | "invalid_value"
  | "missing_required_filter"
  | "not_groupable"
  | "not_summable"
  | "not_numeric"
  | "invalid_order"
  | "cursor_invalid"
  | "cursor_stale";

export type QueryError = {
  readonly code: QueryErrorCode;
  readonly message: string;
  readonly field: string | null;
  /** Lo que sí vale en ese lugar. */
  readonly valid: readonly string[];
};

export type Column = {
  readonly name: string;
  readonly type: FieldType;
  readonly unit: string | null;
  readonly kind: FieldSpec["kind"];
};

export type SummaryResult = {
  readonly fn: SummaryFunction;
  readonly field: string | null;
  readonly value: Cell;
  /** Valores que entraron. */
  readonly used: number;
  /** Filas sin el dato: nunca entran como cero. */
  readonly missing: number;
  /** Por qué no hay valor, o `null`. */
  readonly reason: "no_values" | "mixed_currency" | "mixed_unit" | null;
  readonly currencies?: readonly string[];
};

export type QueryResult = {
  readonly version: typeof OWNER_MCP_QUERY_VERSION;
  readonly dataset: string;
  /** Filas que pasaron los filtros (o grupos, con groupBy). */
  readonly total: number;
  /** Filas que pasaron los filtros, también con groupBy. */
  readonly matchedRows: number;
  readonly offset: number;
  readonly columns: readonly Column[];
  readonly rows: readonly (readonly Cell[])[];
  /** Sobre todas las filas filtradas, no sólo la página. */
  readonly summaries: readonly SummaryResult[];
  readonly nextCursor: string | null;
};

export type QueryOutcome =
  | { readonly ok: true; readonly result: QueryResult }
  | { readonly ok: false; readonly error: QueryError };

const fail = (
  code: QueryErrorCode,
  message: string,
  field: string | null,
  valid: readonly string[],
): QueryOutcome => ({ ok: false, error: { code, message, field, valid } });

/** Minúsculas y sin acentos: «Sintético Norte» encuentra «sintetico-norte». */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[\s_-]+/gu, " ")
    .trim();
}

const DATE_PREFIX = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/u;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

type Matcher = (cell: Cell) => boolean;

function numberOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function matcherOf(
  field: FieldSpec,
  filter: QueryFilter,
): Matcher | QueryError {
  const { op, value } = filter;
  const error = (message: string, valid: readonly string[] = []) => ({
    code: "invalid_value" as const,
    message,
    field: field.name,
    valid,
  });

  if (op === "is_null") return (cell) => cell === null;
  if (op === "not_null") return (cell) => cell !== null;
  if (value === undefined) return error(`El operador ${op} pide un valor.`);

  if (op === "in") {
    if (!Array.isArray(value)) return error("in pide una lista de valores.");
    const items = value.map((item) => {
      if (field.type === "integer") return numberOf(item);
      return typeof item === "string" ? foldText(item) : null;
    });
    if (items.some((item) => item === null))
      return error(
        `Los valores de in tienen que ser ${field.type === "integer" ? "números" : "texto"}.`,
      );
    if (field.type === "enum") {
      const unknown = value.filter(
        (item) => !field.values!.includes(String(item)),
      );
      if (unknown.length > 0)
        return error(`${unknown.join(", ")} no es un valor de ${field.name}.`, [
          ...field.values!,
        ]);
    }
    return (cell) =>
      cell !== null &&
      items.includes(
        field.type === "integer" ? Number(cell) : foldText(String(cell)),
      );
  }
  if (Array.isArray(value))
    return error(`Sólo in acepta una lista; ${op} pide un valor.`);

  switch (field.type) {
    case "decimal":
    case "integer": {
      const target = numberOf(value);
      if (target === null)
        return error(`${field.name} se compara con un número.`);
      const compare = (cell: Cell) => Number(cell) - target;
      return (cell) => {
        if (cell === null) return false;
        const difference = compare(cell);
        switch (op) {
          case "eq":
            return difference === 0;
          case "ne":
            return difference !== 0;
          case "lt":
            return difference < 0;
          case "lte":
            return difference <= 0;
          case "gt":
            return difference > 0;
          default:
            return difference >= 0;
        }
      };
    }
    case "date": {
      if (typeof value !== "string")
        return error(`${field.name} se compara con una fecha AAAA-MM-DD.`);
      if (op === "starts_with") {
        if (!DATE_PREFIX.test(value))
          return error(
            "starts_with en una fecha pide AAAA, AAAA-MM o AAAA-MM-DD.",
          );
        return (cell) => cell !== null && String(cell).startsWith(value);
      }
      if (!ISO_DATE.test(value))
        return error(`${field.name} se compara con una fecha AAAA-MM-DD.`);
      return (cell) => {
        if (cell === null) return false;
        const day = String(cell).slice(0, 10);
        switch (op) {
          case "eq":
            return day === value;
          case "ne":
            return day !== value;
          case "lt":
            return day < value;
          case "lte":
            return day <= value;
          case "gt":
            return day > value;
          default:
            return day >= value;
        }
      };
    }
    case "boolean": {
      if (typeof value !== "boolean")
        return error(`${field.name} se compara con true o false.`, [
          "true",
          "false",
        ]);
      return (cell) =>
        cell !== null && (op === "eq" ? cell === value : cell !== value);
    }
    case "enum": {
      if (typeof value !== "string" || !field.values!.includes(value))
        return error(`${String(value)} no es un valor de ${field.name}.`, [
          ...field.values!,
        ]);
      return (cell) =>
        cell !== null && (op === "eq" ? cell === value : cell !== value);
    }
    default: {
      if (typeof value !== "string")
        return error(`${field.name} se compara con texto.`);
      const target = foldText(value);
      return (cell) => {
        if (cell === null) return false;
        const text = foldText(String(cell));
        switch (op) {
          case "eq":
            return text === target;
          case "ne":
            return text !== target;
          case "contains":
            return text.includes(target);
          default:
            return text.startsWith(target);
        }
      };
    }
  }
}

function compareCells(left: Cell, right: Cell): number {
  if (typeof left === "number" && typeof right === "number")
    return left - right;
  if (typeof left === "boolean" && typeof right === "boolean")
    return Number(left) - Number(right);
  return String(left).localeCompare(String(right), "es");
}

/** Orden estable; lo que falta va al final en las dos direcciones. */
function sortBy<T>(
  items: readonly T[],
  valueOf: (item: T) => Cell,
  direction: "asc" | "desc",
): T[] {
  return items
    .map((item, index) => ({ item, index, value: valueOf(item) }))
    .sort((left, right) => {
      if (left.value === null || right.value === null) {
        if (left.value === right.value) return left.index - right.index;
        return left.value === null ? 1 : -1;
      }
      const order = compareCells(left.value, right.value);
      return (direction === "asc" ? order : -order) || left.index - right.index;
    })
    .map(({ item }) => item);
}

/** Cuantil con interpolación lineal entre los dos valores vecinos. */
function quantile(sorted: readonly number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

/**
 * La columna que da la unidad de un campo: `currency:<campo>` para un monto,
 * `unit:<campo>` cuando cada fila trae la suya (pesos, %, puntos básicos).
 */
function unitColumnOf(field: FieldSpec): {
  readonly column: string;
  readonly reason: "mixed_currency" | "mixed_unit";
} | null {
  if (field.unit?.startsWith("currency:"))
    return {
      column: field.unit.slice("currency:".length),
      reason: "mixed_currency",
    };
  if (field.unit?.startsWith("unit:"))
    return { column: field.unit.slice("unit:".length), reason: "mixed_unit" };
  return null;
}

/**
 * Un promedio o un cuantil sale con dos decimales más que el campo: el R
 * promedio de 0,1613 no es 0,16.
 */
const AVERAGES: ReadonlySet<SummaryFunction> = new Set([
  "mean",
  "median",
  "p25",
  "p75",
]);

export function summaryLabel(summary: QuerySummary): string {
  return summary.field === undefined
    ? summary.fn
    : `${summary.fn}(${summary.field})`;
}

function summarize(
  dataset: DatasetSpec,
  rows: readonly Row[],
  summary: QuerySummary,
): SummaryResult {
  const field =
    summary.field === undefined ? null : fieldOf(dataset, summary.field)!;
  if (field === null)
    return {
      fn: "count",
      field: null,
      value: rows.length,
      used: rows.length,
      missing: 0,
      reason: null,
    };

  const present = rows.filter((row) => row[field.name] !== null);
  const missing = rows.length - present.length;
  const base = { fn: summary.fn, field: field.name, missing };
  if (summary.fn === "count")
    return {
      ...base,
      value: present.length,
      used: present.length,
      reason: null,
    };
  if (present.length === 0)
    return { ...base, value: null, used: 0, reason: "no_values" };

  const unitColumn = unitColumnOf(field);
  if (unitColumn !== null) {
    const currencies = [
      ...new Set(present.map((row) => String(row[unitColumn.column]))),
    ].sort();
    if (currencies.length > 1)
      return {
        ...base,
        value: null,
        used: 0,
        reason: unitColumn.reason,
        currencies,
      };
  }

  if (field.type === "date") {
    const days = present.map((row) => String(row[field.name])).sort();
    return {
      ...base,
      value: summary.fn === "min" ? days[0] : days.at(-1)!,
      used: days.length,
      reason: null,
    };
  }

  const values = present.map((row) => Number(row[field.name]));
  const sorted = [...values].sort((left, right) => left - right);
  const total = values.reduce((sum, value) => sum + value, 0);
  const value = {
    sum: total,
    mean: total / values.length,
    median: quantile(sorted, 0.5),
    min: sorted[0],
    max: sorted.at(-1)!,
    p25: quantile(sorted, 0.25),
    p75: quantile(sorted, 0.75),
  }[summary.fn];
  const shown =
    field.type === "integer" &&
    (summary.fn === "sum" || summary.fn === "min" || summary.fn === "max")
      ? value
      : value.toFixed(
          (field.decimals ?? 2) + (AVERAGES.has(summary.fn) ? 2 : 0),
        );

  return { ...base, value: shown, used: values.length, reason: null };
}

function validateSummary(
  dataset: DatasetSpec,
  summary: QuerySummary,
): QueryError | null {
  if (summary.field === undefined) {
    return summary.fn === "count"
      ? null
      : {
          code: "not_numeric",
          message: `${summary.fn} pide un campo numérico.`,
          field: null,
          valid: numericFields(dataset),
        };
  }
  const field = fieldOf(dataset, summary.field);
  if (field === undefined) return unknownField(dataset, summary.field);
  if (summary.fn === "count") return null;
  if (field.type === "date" && (summary.fn === "min" || summary.fn === "max"))
    return null;
  if (!NUMERIC_TYPES.has(field.type))
    return {
      code: "not_numeric",
      message: `${field.name} no es numérico: ${summary.fn} no se puede calcular.`,
      field: field.name,
      valid: numericFields(dataset),
    };
  if (summary.fn === "sum" && !field.summable)
    return {
      code: "not_summable",
      message: `${field.name} no se suma (un precio o una tasa no se acumula); probá mean o median.`,
      field: field.name,
      valid: dataset.fields.filter((f) => f.summable).map((f) => f.name),
    };
  return null;
}

const numericFields = (dataset: DatasetSpec) =>
  dataset.fields
    .filter((field) => NUMERIC_TYPES.has(field.type))
    .map((field) => field.name);

const unknownField = (dataset: DatasetSpec, name: string): QueryError => ({
  code: "unknown_field",
  message: `${dataset.name} no tiene el campo ${name}.`,
  field: name,
  valid: dataset.fields.map((field) => field.name),
});

function fingerprint(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("base64url")
    .slice(0, 16);
}

type CursorState = {
  readonly o: number;
  readonly d: string;
  readonly q: string;
};

function encodeCursor(state: CursorState): string {
  return Buffer.from(JSON.stringify(state), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): CursorState | null {
  try {
    const state = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    ) as Partial<CursorState>;
    return Number.isInteger(state.o) &&
      (state.o ?? -1) >= 0 &&
      typeof state.d === "string" &&
      typeof state.q === "string"
      ? (state as CursorState)
      : null;
  } catch {
    return null;
  }
}

/**
 * Evalúa un pedido sobre las filas de un dataset. Valida todo antes de leer
 * una fila: un campo, operador, valor o resumen fuera del catálogo se rechaza
 * con lo que sí vale.
 */
export function runQuery(
  dataset: DatasetSpec,
  rows: readonly Row[],
  request: QueryRequest,
): QueryOutcome {
  const requested = request.fields ?? dataset.defaultFields;
  for (const name of requested) {
    if (fieldOf(dataset, name) === undefined) {
      const error = unknownField(dataset, name);
      return fail(error.code, error.message, error.field, error.valid);
    }
  }

  const matchers: { readonly field: string; readonly match: Matcher }[] = [];
  for (const filter of request.filters) {
    const field = fieldOf(dataset, filter.field);
    if (field === undefined) {
      const error = unknownField(dataset, filter.field);
      return fail(error.code, error.message, error.field, error.valid);
    }
    if (!field.filterable)
      return fail(
        "not_filterable",
        `${field.name} no se filtra.`,
        field.name,
        dataset.fields.filter((f) => f.filterable).map((f) => f.name),
      );
    const allowed = OPERATORS_BY_TYPE[field.type];
    if (!allowed.includes(filter.op))
      return fail(
        "operator_not_allowed",
        `${filter.op} no se usa con ${field.name} (${field.type}).`,
        field.name,
        allowed,
      );
    const matcher = matcherOf(field, filter);
    if (typeof matcher !== "function")
      return fail(matcher.code, matcher.message, matcher.field, matcher.valid);
    matchers.push({ field: field.name, match: matcher });
  }

  const filtered = new Set(request.filters.map((filter) => filter.field));
  const lacking = dataset.requiredFilters.filter((name) => !filtered.has(name));
  if (lacking.length > 0)
    return fail(
      "missing_required_filter",
      `${dataset.name} se lee sólo filtrando por ${lacking.join(" y ")}.`,
      lacking[0],
      lacking,
    );

  for (const name of request.groupBy) {
    const field = fieldOf(dataset, name);
    if (field === undefined) {
      const error = unknownField(dataset, name);
      return fail(error.code, error.message, error.field, error.valid);
    }
    if (!field.groupable)
      return fail(
        "not_groupable",
        `${field.name} no se agrupa.`,
        field.name,
        dataset.fields.filter((f) => f.groupable).map((f) => f.name),
      );
  }

  for (const summary of request.summaries) {
    const error = validateSummary(dataset, summary);
    if (error !== null)
      return fail(error.code, error.message, error.field, error.valid);
  }

  const grouped = request.groupBy.length > 0;
  const orderable = grouped
    ? [
        ...request.groupBy,
        "count",
        "sharePct",
        ...request.summaries.map(summaryLabel),
      ]
    : dataset.fields.map((field) => field.name);
  const order =
    request.orderBy ??
    (grouped
      ? { field: "count", direction: "desc" as const }
      : dataset.defaultOrder);
  if (!orderable.includes(order.field))
    return fail(
      "invalid_order",
      grouped
        ? `Con groupBy se ordena por una agrupación, count o un resumen pedido.`
        : `${dataset.name} no tiene el campo ${order.field}.`,
      order.field,
      orderable,
    );

  const { cursor, limit, ...query } = request;
  const queryPrint = fingerprint(query);
  const dataPrint = fingerprint(rows);
  let offset = 0;
  if (cursor !== undefined) {
    const state = decodeCursor(cursor);
    if (state === null || state.q !== queryPrint)
      return fail(
        "cursor_invalid",
        "El cursor no es de esta consulta: repetí el mismo pedido sin cursor.",
        "cursor",
        [],
      );
    if (state.d !== dataPrint)
      return fail(
        "cursor_stale",
        "Los datos cambiaron desde la página anterior: volvé a empezar sin cursor.",
        "cursor",
        [],
      );
    offset = state.o;
  }

  const kept = rows.filter((row) =>
    matchers.every(({ field, match }) => match(row[field] ?? null)),
  );
  const summaries = grouped
    ? []
    : request.summaries.map((summary) => summarize(dataset, kept, summary));

  let columns: Column[];
  let lines: (readonly Cell[])[];

  if (grouped) {
    const fields = request.groupBy.map((name) => fieldOf(dataset, name)!);
    const groups = new Map<string, Row[]>();
    for (const row of kept) {
      const key = JSON.stringify(fields.map((field) => row[field.name]));
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    const built = [...groups.values()].map((members) => {
      const cells: Record<string, Cell> = {
        count: members.length,
        sharePct: ((members.length / kept.length) * 100).toFixed(2),
      };
      for (const field of fields)
        cells[field.name] = formatCell(field, members[0][field.name]);
      for (const summary of request.summaries) {
        const result = summarize(dataset, members, summary);
        cells[summaryLabel(summary)] = result.value;
        cells[`${summaryLabel(summary)}.missing`] = result.missing;
      }
      return { cells, raw: members[0], count: members.length, members };
    });
    const sorted = sortBy(
      built,
      (group) => {
        if (order.field === "count" || order.field === "sharePct")
          return group.count;
        if (request.groupBy.includes(order.field))
          return group.raw[order.field];
        const value = group.cells[order.field];
        return value === null ? null : Number(value);
      },
      order.direction,
    );
    const labels = request.summaries.flatMap((summary) => [
      summaryLabel(summary),
      `${summaryLabel(summary)}.missing`,
    ]);
    columns = [
      ...fields.map(columnOf),
      { name: "count", type: "integer", unit: null, kind: "computed" },
      { name: "sharePct", type: "decimal", unit: "%", kind: "computed" },
      ...labels.map((name): Column => ({
        name,
        type: name.endsWith(".missing") ? "integer" : "decimal",
        unit: name.endsWith(".missing")
          ? null
          : (fieldOf(dataset, name.slice(name.indexOf("(") + 1, -1))?.unit ??
            null),
        kind: "computed",
      })),
    ];
    lines = sorted.map((group) =>
      columns.map((column) => group.cells[column.name] ?? null),
    );
  } else {
    const sorted = sortBy(kept, (row) => row[order.field], order.direction);
    const fields = requested.map((name) => fieldOf(dataset, name)!);
    columns = fields.map(columnOf);
    lines = sorted.map((row) =>
      fields.map((field) => formatCell(field, row[field.name])),
    );
  }

  const page = lines.slice(offset, offset + limit);
  const next = offset + limit;
  return {
    ok: true,
    result: {
      version: OWNER_MCP_QUERY_VERSION,
      dataset: dataset.name,
      total: lines.length,
      matchedRows: kept.length,
      offset,
      columns,
      rows: page,
      summaries,
      nextCursor:
        next < lines.length
          ? encodeCursor({ o: next, d: dataPrint, q: queryPrint })
          : null,
    },
  };
}

const columnOf = (field: FieldSpec): Column => ({
  name: field.name,
  type: field.type,
  unit: field.unit,
  kind: field.kind,
});

/**
 * El pedido validado sin leer nada: lo que `runQuery` rechazaría con cualquier
 * dato. El motor lo usa antes de leer un sector o una serie, que cuestan
 * transferencia (ADR 0090).
 */
export function checkQuery(
  dataset: DatasetSpec,
  request: QueryRequest,
): QueryError | null {
  const withoutCursor: QueryRequest = { ...request };
  delete withoutCursor.cursor;
  const outcome = runQuery(dataset, [], withoutCursor);
  return outcome.ok ? null : outcome.error;
}
