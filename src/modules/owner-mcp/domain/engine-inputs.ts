import { z } from "zod";

import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import {
  NOTE_EVIDENCE_LIMIT,
  NOTE_KINDS,
  NOTE_TEXT_LIMIT,
  noteEvidenceSchema,
  noteSubjectSchema,
  PREDICTION_OPERATORS,
} from "@/modules/assistant-notebook/domain/assistant-notebook";
import {
  BASIS_DETAIL_LIMIT,
  CHANGE_REASON_LIMIT,
  SETTINGS_BASIS_KINDS,
} from "@/modules/real-estate/domain/change-provenance";
import { DEAL_PARAMETER_KEYS } from "@/modules/real-estate/domain/deal-settings";
import { PROPERTY_TYPES } from "@/modules/real-estate/domain/listing-capture";
import { THESIS_DEAL_KINDS } from "@/modules/real-estate/domain/real-estate-thesis";
import { CONTRIBUTION_SOURCES } from "@/modules/wealth/domain/contribution-router";
import { orderRequestSchema } from "@/modules/wealth/domain/iol-orders";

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

export const SEARCH_KINDS = [
  "company",
  "property",
  "trade",
  "note",
  "guide",
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const searchInputSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .describe(
      "Ticker, nombre, código, dirección, barrio o enlace de un aviso, símbolo de un trade o tema.",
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
      "summary para decidir, full para lo de la página, evidence para versiones y fuentes; drivers: en company cuánto mueve el valor cada supuesto; en property qué tiene que salir bien en cada negocio (el quiebre de cada variable).",
    ),
});

export const SIMULATION_MODELS = [
  "valuation",
  "property",
  "contribution",
] as const;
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
  contribution: z
    .strictObject({
      amount: z
        .number()
        .positive()
        .max(999_999_999_999)
        .refine(
          (value) => Number(value.toFixed(2)) === value,
          "hasta dos decimales",
        ),
      currency: z.enum(["USD", "ARS"]),
      source: z
        .enum(CONTRIBUTION_SOURCES)
        .describe(
          "new es plata que todavía no está en la cuenta; in_account, un cobro o saldo que ya está.",
        ),
    })
    .optional()
    .describe("Con contribution, el aporte a repartir según el plan."),
});
export type SimulationScenario = z.output<typeof scenarioSchema>;

export const simulateInputSchema = z.strictObject({
  model: z
    .enum(SIMULATION_MODELS)
    .describe(
      "valuation: una empresa valuada; property: la lista de casas; contribution: a dónde iría un aporte según el plan de los titulares.",
    ),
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

/** `refresh_accounts` (`F16-10`): no elige cuenta ni parte; lo decide el portal. */
export const refreshAccountsInputSchema = z.strictObject({});

const holderLabelSchema = z
  .string()
  .regex(/^Titular [A-Z]$/u)
  .describe("La cuenta: Titular A, Titular B…");

/** `request_order` (`F16-13`): una orden, una caución o un fondo, sobre una cuenta. */
export const requestOrderInputSchema = z.strictObject({
  requestId: z
    .uuid()
    .toLowerCase()
    .describe(
      "Un UUID nuevo por cada orden que quiere el owner; el mismo si repetís la llamada.",
    ),
  holder: holderLabelSchema,
  order: orderRequestSchema,
});
export type RequestOrderInput = z.output<typeof requestOrderInputSchema>;

export const listOrdersInputSchema = z.strictObject({
  holder: holderLabelSchema,
});

/**
 * `write_note` (`F14-05`): una nota del asistente en el cuaderno. Sólo agrega;
 * el autor lo pone el servidor.
 */
export const writeNoteInputSchema = z.strictObject({
  kind: z
    .enum(NOTE_KINDS)
    .describe(
      "observation, hypothesis (puede predecir), decision (sólo si el owner decidió) u open_question (lo que el portal no pudo responder).",
    ),
  subject: noteSubjectSchema,
  text: z
    .string()
    .trim()
    .min(1)
    .max(NOTE_TEXT_LIMIT)
    .describe("Texto plano, hasta 2.000 caracteres."),
  evidence: z
    .array(noteEvidenceSchema)
    .max(NOTE_EVIDENCE_LIMIT)
    .default([])
    .describe("Hasta diez referencias con el valor que se leyó y su fecha."),
  prediction: z
    .strictObject({
      field: z
        .string()
        .describe(
          "<dataset>.<campo> numérico del sujeto, como companies.priceToValue.",
        ),
      operator: z.enum(PREDICTION_OPERATORS),
      value: z.number().finite().describe("El umbral, en la unidad del campo."),
      dueOn: z.iso.date().describe("Cuándo vence; después de hoy."),
    })
    .optional()
    .describe("Sólo en una hipótesis: el código la resuelve al vencer."),
});
export type WriteNoteInput = z.output<typeof writeNoteInputSchema>;

/**
 * Un cambio de la lista cerrada (`F14-06`, ADR 0091 sección 7): los números de
 * los negocios de inmuebles o una tesis. Se valida con el schema de su página
 * en el servidor; acá sólo se cierra la forma.
 */
const settingsChangeSchema = z.strictObject({
  kind: z.literal("property_settings"),
  parameters: z
    .strictObject(
      Object.fromEntries(
        DEAL_PARAMETER_KEYS.map((key) => [
          key,
          z.number().finite().nullable().optional(),
        ]),
      ) as Record<
        (typeof DEAL_PARAMETER_KEYS)[number],
        z.ZodOptional<z.ZodNullable<z.ZodNumber>>
      >,
    )
    .optional()
    .describe(
      "Números por clave, en la unidad de get_guide property:parameters (por cientos en %: 10 es 10 %); null vuelve al valor del portal.",
    ),
  iccMonth: z
    .string()
    .regex(/^20\d{2}-(?:0[1-9]|1[0-2])$/u)
    .nullable()
    .optional()
    .describe(
      "El mes (AAAA-MM, ya terminado) del ICC propio; null, el del portal.",
    ),
  off: z
    .array(z.enum(BUSINESS_KINDS))
    .max(BUSINESS_KINDS.length)
    .optional()
    .describe("La lista entera de negocios apagados; [] los prende todos."),
  basis: z
    .strictObject({
      kind: z.enum(SETTINGS_BASIS_KINDS),
      detail: z.string().max(BASIS_DETAIL_LIMIT),
    })
    .optional()
    .describe(
      "Obligatorio: en qué se apoya (quote, published_rent, closed_sale, official_index u owner_preference) y el detalle: de quién, de cuándo, cuánto.",
    ),
});

const thesisChangeSchema = z.strictObject({
  kind: z.literal("property_thesis"),
  thesis: z
    .union([z.literal("new"), z.uuid()])
    .describe("new para crear una, o el id de get_guide property:theses."),
  name: z.string().max(60).optional(),
  dealKind: z.enum(THESIS_DEAL_KINDS).optional(),
  barrios: z
    .array(z.string().max(64))
    .max(30)
    .optional()
    .describe("Claves de barrio, como en get_guide property:theses."),
  includeNeighbors: z.boolean().optional(),
  propertyTypes: z
    .array(z.enum(PROPERTY_TYPES))
    .max(PROPERTY_TYPES.length)
    .optional(),
  priceMinUsd: z.number().int().nullable().optional(),
  priceMaxUsd: z.number().int().nullable().optional(),
  almostWithinPct: z
    .number()
    .finite()
    .optional()
    .describe("La baja máxima para «casi pasa», en % (15 es 15 %)."),
  archived: z.boolean().optional(),
});

export const changeSchema = z.discriminatedUnion("kind", [
  settingsChangeSchema,
  thesisChangeSchema,
]);
export type ChangeInput = z.output<typeof changeSchema>;

export const prepareChangeInputSchema = z.strictObject({
  change: changeSchema,
});

export const applyChangeInputSchema = z.strictObject({
  change: changeSchema.describe(
    "El mismo cambio que devolvió prepare_change, entero: es lo que el owner aprueba.",
  ),
  reason: z
    .string()
    .max(CHANGE_REASON_LIMIT)
    .describe("Por qué, en una o dos frases: queda guardado con el cambio."),
  revision: z
    .string()
    .max(80)
    .describe("La revisión que devolvió prepare_change."),
  previewHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/u)
    .describe("El hash que devolvió prepare_change."),
});
export type ApplyChangeInput = z.output<typeof applyChangeInputSchema>;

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
