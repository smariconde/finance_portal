import { z } from "zod";

import { tradeRefSchema } from "@/modules/trading/domain/trade-annotation";
import { valuationTickerSchema } from "@/modules/valuation/domain/valuation-job";

/**
 * El catálogo del MCP del owner
 * ([ADR 0078](../../../../docs/architecture/adr/0078-owner-read-only-mcp.md),
 * sección 3). Cada herramienta envuelve la lectura de una página, nunca una
 * copia de su lógica; no escribe, no abre la red y no lee la cuenta en vivo.
 *
 * `1.0.0` trae valuaciones y diario. Las demás lecturas (matrices, Argentina,
 * estadísticas, plan) entran de a una, cada una con su versión nueva.
 *
 * `1.1.0` (`F6-45`): una corrida rechazada trae `failure` con su código, el
 * mensaje del motor (las reglas que fallaron) y los campos que nombra, en
 * lugar de sólo `failureCode`.
 *
 * `1.2.0` (`F6-51`): cada corrida, en la lista y en el detalle, trae `review`
 * (`run-review-1.0.0`): sus marcas —`experimental` separado de
 * `requires_review`— y los controles de revisión fallados con el caso donde
 * fallaron (`base`, `bear`, `bull`). `failedChecks` del detalle suma bear y
 * bull con su `origins`; `status` sigue siendo el guardado.
 *
 * `2.0.0` (`F14-02`, [ADR 0091](../../../../docs/architecture/adr/0091-owner-assistant-mcp-engine.md)):
 * el motor —`get_overview`, `get_guide`, `search`, `query_data` y
 * `get_record`— sobre un catálogo de datasets (`companies`, `properties`). Las
 * cuatro herramientas de `1.2.0` siguen hasta `F14-03`. El tope baja a 40.000
 * caracteres, debajo del corte de Claude Code.
 */
export const PORTAL_MCP_TOOLS_VERSION = "portal-mcp-tools-2.0.0";

/**
 * Tope de cada respuesta, en caracteres: Claude Code guarda en un archivo todo
 * resultado de más de 50.000. Una lectura más grande se acota, nunca se trunca.
 */
export const MCP_RESPONSE_CHAR_LIMIT = 40_000;

/** De dónde sale cada sección de una respuesta, para `ownerAssistant`. */
export const VALUATION_RUN_SOURCES = [
  "sec-edgar",
  "damodaran-current-data",
] as const;
export const VALUATION_MARKET_SOURCES = ["yahoo-finance"] as const;
export const VALUATION_CEDEAR_SOURCES = [
  "comafi-cedear",
  "caja-valores-cedear",
] as const;
export const JOURNAL_SOURCES = ["schwab-trader"] as const;

const isoDate = z.iso.date();

export const listValuationsInputSchema = z.strictObject({});

export const getValuationInputSchema = z.strictObject({
  ticker: valuationTickerSchema.describe(
    "Ticker del universo, por ejemplo AAPL o BRK.B.",
  ),
});

export const listTradesInputSchema = z
  .strictObject({
    from: isoDate
      .optional()
      .describe("Primer día de apertura (YYYY-MM-DD, hora de Nueva York)."),
    to: isoDate
      .optional()
      .describe("Último día de apertura (YYYY-MM-DD, hora de Nueva York)."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(100)
      .describe("Máximo de trades, los más recientes primero."),
  })
  .refine(
    (input) =>
      input.from === undefined ||
      input.to === undefined ||
      input.from <= input.to,
    { message: "from must not be after to", path: ["from"] },
  );

export const getTradeInputSchema = z.strictObject({
  ref: tradeRefSchema.describe(
    "Referencia del trade como la da list_trades (`<instrumento>-<fill>`).",
  ),
});

export const MCP_TOOLS = [
  {
    name: "get_overview",
    title: "Panorama del portal",
    description:
      "Empezá acá: qué áreas tiene el portal, cuántas filas y de cuándo, qué quedó por revisar y qué datasets y guías hay.",
  },
  {
    name: "get_guide",
    title: "Guía",
    description:
      "Cómo se calcula algo, cómo se lee, con qué cruzarlo, sus trampas y qué no puede decir; los campos de cada dataset y los números de los negocios de inmuebles. Sin topic, la lista de temas.",
  },
  {
    name: "search",
    title: "Buscar",
    description:
      "Encontrar una empresa (ticker o nombre), una casa (código o barrio) o un tema de guía por texto, y obtener su referencia para get_record.",
  },
  {
    name: "query_data",
    title: "Consultar un dataset",
    description:
      "Filtrar, ordenar, agrupar y resumir (count, sum, mean, median, min, max, p25, p75) un dataset del catálogo en el servidor. Usalo en lugar de hacer cuentas a mano. Los campos válidos están en get_guide dataset:<nombre>.",
  },
  {
    name: "get_record",
    title: "Abrir una referencia",
    description:
      "Abrir company:<ticker> o property:<portal>.<código> en la vista summary (decidir si seguir), full (lo que muestra la página: supuestos, costo de capital, negocios y descartes) o evidence (versiones, hashes y fuentes).",
  },
  {
    name: "list_valuations",
    title: "Empresas valuadas",
    description:
      "La última valuación registrada de cada empresa: método, estado, valor por acción, cierre al día de la corrida y price/value. Sólo lo guardado.",
  },
  {
    name: "get_valuation",
    title: "Valuación de un ticker",
    description:
      "La última corrida registrada de un ticker con su procedencia: valor por acción con bear y bull, rigor, cierre al as_of, lo que exige el precio y el acceso por CEDEAR. Nunca recalcula ni encola.",
  },
  {
    name: "list_trades",
    title: "Trades del diario",
    description:
      "Los trades del diario de la cuenta Schwab guardados en el portal: entrada, salida, P&L realizado, R con el stop planeado, setup y revisión. Nunca lee la cuenta en vivo.",
  },
  {
    name: "get_trade",
    title: "Un trade del diario",
    description:
      "Un trade con sus ejecuciones, el plan, la adherencia, la emoción y las notas del owner, R y reward/risk planeado.",
  },
] as const;

export type McpToolName = (typeof MCP_TOOLS)[number]["name"];

export function isMcpToolName(value: unknown): value is McpToolName {
  return MCP_TOOLS.some((tool) => tool.name === value);
}

/** Una respuesta que excede el tope se rechaza con su tamaño, nunca se corta. */
export class McpResponseTooLargeError extends Error {
  readonly characters: number;

  constructor(characters: number) {
    super(`The response has ${characters} characters, above the MCP limit.`);
    this.name = "McpResponseTooLargeError";
    this.characters = characters;
  }
}

/** El JSON de una respuesta y su peso, o el error si pasa el tope. */
export function boundedJson(value: unknown): {
  readonly text: string;
  readonly bytes: number;
} {
  const text = JSON.stringify(value);

  if (text.length > MCP_RESPONSE_CHAR_LIMIT) {
    throw new McpResponseTooLargeError(text.length);
  }

  return { text, bytes: Buffer.byteLength(text, "utf8") };
}
