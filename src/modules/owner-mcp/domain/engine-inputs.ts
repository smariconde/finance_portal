import { z } from "zod";

import { recordRefSchema } from "./record-ref";

/**
 * Las entradas de las herramientas del motor (`portal-mcp-tools-2.0.0`): todas
 * cerradas, sin texto que llegue a una consulta ni una URL (`TM-03`, `TM-07`).
 */
export const getOverviewInputSchema = z.strictObject({});

export const getGuideInputSchema = z.strictObject({
  topic: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .optional()
    .describe(
      "Un tema, como dataset:companies o method:fcff; sin él, la lista.",
    ),
});

export const SEARCH_KINDS = ["company", "property", "trade", "guide"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const searchInputSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe(
      "Ticker, nombre, código de aviso, barrio, símbolo de un trade o tema.",
    ),
  kinds: z
    .array(z.enum(SEARCH_KINDS))
    .min(1)
    .max(SEARCH_KINDS.length)
    .optional()
    .describe("Dónde buscar; sin él, en todo."),
  limit: z.number().int().min(1).max(20).default(10),
});

export const RECORD_VIEWS = ["summary", "full", "evidence"] as const;
export type RecordView = (typeof RECORD_VIEWS)[number];

export const getRecordInputSchema = z.strictObject({
  ref: recordRefSchema,
  view: z
    .enum(RECORD_VIEWS)
    .default("summary")
    .describe(
      "summary para decidir, full para lo de la página, evidence para versiones y fuentes.",
    ),
});

/**
 * Un rechazo del motor: qué pasó, lo que sí vale y el pedido que lo resuelve.
 * Nunca un host, SQL o la pila (`TM-02`).
 */
export class EngineError extends Error {
  readonly code: string;
  readonly valid: readonly string[];
  readonly fix: string;

  constructor(input: {
    readonly code: string;
    readonly message: string;
    readonly valid?: readonly string[];
    readonly fix: string;
  }) {
    super(input.message);
    this.name = "EngineError";
    this.code = input.code;
    this.valid = input.valid ?? [];
    this.fix = input.fix;
  }
}
