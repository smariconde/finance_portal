import { describe, expect, it } from "vitest";

import type { DatasetSpec, FieldSpec, Row } from "./dataset-catalog";
import { queryRequestSchema, runQuery } from "./query-data";

const field = (
  name: string,
  type: FieldSpec["type"],
  extra: Partial<FieldSpec> = {},
): FieldSpec => ({
  name,
  type,
  description: name,
  unit: null,
  kind: "reported",
  sources: [],
  filterable: true,
  groupable: false,
  summable: false,
  ...extra,
});

const DATASET: DatasetSpec = {
  name: "sample",
  rowIs: "una fila",
  description: "prueba",
  guide: "dataset:sample",
  defaultFields: ["id", "pnl"],
  requiredFilters: [],
  defaultOrder: { field: "id", direction: "asc" },
  fields: [
    field("id", "text"),
    field("setup", "enum", { values: ["a", "b"], groupable: true }),
    field("pnl", "decimal", {
      decimals: 2,
      summable: true,
      unit: "currency:currency",
    }),
    field("currency", "text", { groupable: true }),
    field("price", "decimal", { decimals: 2 }),
    field("day", "date"),
    field("name", "text"),
  ],
};

const ROWS: Row[] = [
  {
    id: "t1",
    setup: "a",
    pnl: 10,
    currency: "USD",
    price: 5,
    day: "2026-11-02",
    name: "Sintético Norte",
  },
  {
    id: "t2",
    setup: "a",
    pnl: null,
    currency: "USD",
    price: 7,
    day: "2026-11-10",
    name: "Sur",
  },
  {
    id: "t3",
    setup: "b",
    pnl: -4.5,
    currency: "USD",
    price: null,
    day: "2026-10-30",
    name: "norte bajo",
  },
  {
    id: "t4",
    setup: "b",
    pnl: 2,
    currency: "USD",
    price: 9,
    day: "2026-12-01",
    name: null,
  },
];

const query = (input: Record<string, unknown>) =>
  runQuery(
    DATASET,
    ROWS,
    queryRequestSchema.parse({ dataset: "sample", ...input }),
  );

describe("owner-mcp-query-1.1.0", () => {
  it("un dato que falta no suma como cero y se cuenta", () => {
    const outcome = query({
      summaries: [
        { fn: "sum", field: "pnl" },
        { fn: "mean", field: "pnl" },
        { fn: "count" },
      ],
    });
    if (!outcome.ok) throw new Error(outcome.error.message);
    expect(outcome.result.summaries).toEqual([
      {
        fn: "sum",
        field: "pnl",
        value: "7.50",
        used: 3,
        missing: 1,
        reason: null,
      },
      {
        fn: "mean",
        field: "pnl",
        value: "2.5000",
        used: 3,
        missing: 1,
        reason: null,
      },
      { fn: "count", field: null, value: 4, used: 4, missing: 0, reason: null },
    ]);
  });

  it("un filtro no deja pasar un null salvo is_null", () => {
    const below = query({
      filters: [{ field: "price", op: "lt", value: 100 }],
    });
    const missing = query({ filters: [{ field: "price", op: "is_null" }] });
    if (!below.ok || !missing.ok) throw new Error("must run");
    expect(below.result.total).toBe(3);
    expect(missing.result.rows).toEqual([["t3", "-4.50"]]);
  });

  it("el texto se compara sin acentos ni mayúsculas, y las fechas por prefijo", () => {
    const text = query({
      filters: [{ field: "name", op: "contains", value: "NORTE" }],
    });
    const month = query({
      filters: [{ field: "day", op: "starts_with", value: "2026-11" }],
    });
    if (!text.ok || !month.ok) throw new Error("must run");
    expect(text.result.rows.map((row) => row[0])).toEqual(["t1", "t3"]);
    expect(month.result.rows.map((row) => row[0])).toEqual(["t1", "t2"]);
  });

  it("agrupa con count y resúmenes, y ordena por un resumen", () => {
    const outcome = query({
      groupBy: ["setup"],
      summaries: [{ fn: "sum", field: "pnl" }],
      orderBy: { field: "sum(pnl)", direction: "desc" },
    });
    if (!outcome.ok) throw new Error(outcome.error.message);
    expect(outcome.result.columns.map((column) => column.name)).toEqual([
      "setup",
      "count",
      "sharePct",
      "sum(pnl)",
      "sum(pnl).missing",
    ]);
    expect(outcome.result.rows).toEqual([
      ["a", 2, "50.00", "10.00", 1],
      ["b", 2, "50.00", "-2.50", 0],
    ]);
    expect(outcome.result.matchedRows).toBe(4);
  });

  it("rechaza lo que el catálogo no declara diciendo qué vale", () => {
    const unknown = query({ fields: ["id", "secret"] });
    const notSummable = query({ summaries: [{ fn: "sum", field: "price" }] });
    const operator = query({
      filters: [{ field: "setup", op: "lt", value: "a" }],
    });
    const value = query({
      filters: [{ field: "setup", op: "eq", value: "z" }],
    });
    const group = query({ groupBy: ["pnl"] });

    expect(unknown).toMatchObject({
      ok: false,
      error: { code: "unknown_field", field: "secret" },
    });
    if (!unknown.ok) expect(unknown.error.valid).toContain("pnl");
    expect(notSummable).toMatchObject({
      ok: false,
      error: { code: "not_summable", valid: ["pnl"] },
    });
    expect(operator).toMatchObject({
      ok: false,
      error: {
        code: "operator_not_allowed",
        valid: ["eq", "ne", "in", "is_null", "not_null"],
      },
    });
    expect(value).toMatchObject({
      ok: false,
      error: { code: "invalid_value", valid: ["a", "b"] },
    });
    expect(group).toMatchObject({
      ok: false,
      error: { code: "not_groupable" },
    });
  });

  it("los tamaños fuera del catálogo los rechaza el schema", () => {
    expect(
      queryRequestSchema.safeParse({ dataset: "x", limit: 201 }).success,
    ).toBe(false);
    expect(
      queryRequestSchema.safeParse({
        dataset: "x",
        filters: Array.from({ length: 9 }, () => ({
          field: "id",
          op: "not_null",
        })),
      }).success,
    ).toBe(false);
    expect(
      queryRequestSchema.safeParse({ dataset: "x", sql: "select 1" }).success,
    ).toBe(false);
  });

  it("mezclar monedas no suma: dice cuáles", () => {
    const rows = [...ROWS, { ...ROWS[0], id: "t5", currency: "EUR" }];
    const outcome = runQuery(
      DATASET,
      rows,
      queryRequestSchema.parse({
        dataset: "sample",
        summaries: [{ fn: "sum", field: "pnl" }],
      }),
    );
    if (!outcome.ok) throw new Error("must run");
    expect(outcome.result.summaries[0]).toMatchObject({
      value: null,
      reason: "mixed_currency",
      currencies: ["EUR", "USD"],
    });
  });

  it("pagina con cursor y rechaza uno de datos que cambiaron", () => {
    const first = query({ limit: 3 });
    if (!first.ok) throw new Error("must run");
    expect(first.result.rows).toHaveLength(3);
    const cursor = first.result.nextCursor!;
    const second = query({ limit: 3, cursor });
    if (!second.ok) throw new Error("must run");
    expect(second.result.rows.map((row) => row[0])).toEqual(["t4"]);
    expect(second.result.nextCursor).toBeNull();

    const changed = runQuery(
      DATASET,
      ROWS.slice(1),
      queryRequestSchema.parse({ dataset: "sample", limit: 3, cursor }),
    );
    expect(changed).toMatchObject({
      ok: false,
      error: { code: "cursor_stale" },
    });
    expect(query({ limit: 3, cursor, groupBy: ["setup"] })).toMatchObject({
      ok: false,
      error: { code: "cursor_invalid" },
    });
  });

  it("lo que falta va al final en las dos direcciones", () => {
    const up = query({
      fields: ["id"],
      orderBy: { field: "price", direction: "asc" },
    });
    const down = query({
      fields: ["id"],
      orderBy: { field: "price", direction: "desc" },
    });
    if (!up.ok || !down.ok) throw new Error("must run");
    expect(up.result.rows.flat()).toEqual(["t1", "t2", "t4", "t3"]);
    expect(down.result.rows.flat()).toEqual(["t4", "t2", "t1", "t3"]);
  });

  it("un filtro obligatorio que falta se nombra", () => {
    const outcome = runQuery(
      { ...DATASET, requiredFilters: ["setup"] },
      ROWS,
      queryRequestSchema.parse({ dataset: "sample" }),
    );
    expect(outcome).toMatchObject({
      ok: false,
      error: { code: "missing_required_filter", valid: ["setup"] },
    });
  });
});
