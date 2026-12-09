import { z } from "zod";

import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import { DEAL_PARAMETER_KEYS } from "@/modules/real-estate/domain/deal-settings";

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

export const RECORD_VIEWS = ["summary", "full", "evidence", "drivers"] as const;
export type RecordView = (typeof RECORD_VIEWS)[number];

export const getRecordInputSchema = z.strictObject({
  ref: recordRefSchema,
  view: z
    .enum(RECORD_VIEWS)
    .default("summary")
    .describe(
      "summary para decidir, full para lo de la página, evidence para versiones y fuentes; drivers (sólo company) cuánto mueve el valor cada supuesto.",
    ),
});

export const SIMULATION_MODELS = ["valuation", "property"] as const;
export type SimulationModel = (typeof SIMULATION_MODELS)[number];
export const MAX_SIMULATION_SCENARIOS = 8;

const percent = z.number().finite();

/**
 * Un escenario de `simulate`: los supuestos que se mueven, en por ciento (25
 * es 25 %). Una valuación usa los cuatro drivers; una casa, los números de
 * Configuración por su clave y los negocios apagados. Lo que no se nombra
 * queda como está.
 */
const scenarioSchema = z.strictObject({
  label: z.string().trim().min(1).max(60).optional(),
  revenueGrowthPct: percent
    .optional()
    .describe(
      "Crecimiento de ventas de los años 1–5, en %; converge al terminal.",
    ),
  ebitMarginPct: percent
    .optional()
    .describe("Margen EBIT de todos los años y del terminal, en %."),
  terminalReturnOnCapitalPct: percent
    .optional()
    .describe("ROIC terminal, en %."),
  discountRatePct: percent
    .optional()
    .describe(
      "Una sola tasa de descuento para todos los años y el terminal, en %.",
    ),
  parameters: z
    .strictObject(
      Object.fromEntries(
        DEAL_PARAMETER_KEYS.map((key) => [key, z.number().finite().optional()]),
      ) as Record<
        (typeof DEAL_PARAMETER_KEYS)[number],
        z.ZodOptional<z.ZodNumber>
      >,
    )
    .optional()
    .describe(
      "Números de los negocios por clave, en la unidad de get_guide property:parameters (por cientos en %: 10 es 10 %).",
    ),
  off: z
    .array(z.enum(BUSINESS_KINDS))
    .max(BUSINESS_KINDS.length)
    .optional()
    .describe("Los negocios apagados en el escenario; sin él, los de hoy."),
});
export type SimulationScenario = z.output<typeof scenarioSchema>;

export const simulateInputSchema = z.strictObject({
  model: z
    .enum(SIMULATION_MODELS)
    .describe("valuation: una empresa valuada; property: la lista de casas."),
  ref: recordRefSchema
    .optional()
    .describe("Con valuation, la empresa: company:<ticker>."),
  scenarios: z
    .array(scenarioSchema)
    .min(1)
    .max(MAX_SIMULATION_SCENARIOS)
    .describe("De 1 a 8 escenarios, cada uno contra lo guardado."),
});
export type SimulateInput = z.output<typeof simulateInputSchema>;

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
