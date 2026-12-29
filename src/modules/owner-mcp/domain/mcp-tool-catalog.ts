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
 * `get_record`— sobre un catálogo de datasets (`companies`, `properties`). El
 * tope baja a 40.000 caracteres, debajo del corte de Claude Code. Desde
 * `F14-03` el catálogo cubre trades, ideas, matrices de sector, Argentina y la
 * agenda, y las cuatro herramientas de `1.2.0` se retiran: el motor responde
 * todo lo que respondían. Desde `F14-04`, `simulate` recalcula una valuación
 * o la lista de casas con otros supuestos, sin escribir, y `get_record` suma
 * la vista `drivers`. Desde `F14-05`, `write_note` agrega una nota al cuaderno
 * —con su propia cuota— y `notes` es un dataset. Desde `F14-06`,
 * `prepare_change` muestra un cambio a los números de inmuebles o a una tesis
 * sin guardarlo y `apply_change` lo guarda con el permiso del owner en cada
 * llamada (`anthropic/requiresUserInteraction`), sólo si coincide con lo
 * mostrado. Desde `F15-15`, `search` encuentra una casa por dirección o por
 * el enlace de su aviso, `evidence` trae el desglose de cada negocio y
 * `property_comparables` es un dataset. Una oferta puntual la calcula el
 * agente con esas cifras: no hay simulador por casa (owner, 2026-12-21).
 *
 * `2.1.0` (`F16-10`): el patrimonio familiar —`wealth_positions`,
 * `wealth_flows`, `wealth_returns`, `bonds`, `wealth:plan` y `wealth:cash`—,
 * `simulate` sobre un aporte y `refresh_accounts`, que abre la red.
 *
 * `2.2.0` (`F16-13`): `request_order` valida una orden en IOL y devuelve el enlace
 * donde el titular la confirma; `list_orders` dice qué se pidió y qué tiene IOL.
 *
 * `2.3.0`: el plan de los titulares se retiró de Torii (owner, 2026-12-28) y con él
 * `wealth:plan` y `simulate` sobre un aporte. El plan lo arma el agente con las
 * tenencias, los cobros, la plata quieta y los bonos.
 *
 * `2.4.0` (`F15-28`): `argentina_series` lee sólo las series pedidas y las respuestas
 * dicen cuánto se gastó de la base en el día.
 *
 * `2.5.0` (`F17-02`): los ahorros personales del owner, `savings_positions`.
 *
 * `2.6.0` (`F17-03`): lo que rindieron y sus movimientos, `savings_returns` y
 * `savings_movements`.
 */
export const PORTAL_MCP_TOOLS_VERSION = "portal-mcp-tools-2.6.0";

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
      "Encontrar una empresa (ticker o nombre), una casa (dirección, barrio, código o enlace del aviso), un trade (símbolo), una nota del cuaderno (texto o sujeto) o un tema de guía por texto, y obtener su referencia para get_record.",
  },
  {
    name: "query_data",
    title: "Consultar un dataset",
    description:
      "Filtrar, ordenar, agrupar y resumir (count, sum, mean, median, min, max, p25, p75) un dataset del catálogo en el servidor: companies, properties, property_comparables, trades, trade_ideas, sector_risk, sector_divergence, argentina_series, calendar_events, notes (el cuaderno), wealth_positions, wealth_flows y wealth_returns (las cuentas de la familia en IOL), savings_positions, savings_returns y savings_movements (los ahorros personales del owner en Balanz, aparte) y bonds (ON, bonos y letras). Usalo en lugar de hacer cuentas a mano. Los campos válidos están en get_guide dataset:<nombre>.",
  },
  {
    name: "get_record",
    title: "Abrir una referencia",
    description:
      "Abrir company:<ticker> o property:<portal>.<código> en la vista summary (decidir si seguir), full (lo que muestra la página: supuestos, costo de capital, negocios y descartes; de una casa, además dirección, enlaces, expensas e historial de precios) o evidence (versiones, hashes y fuentes; de una casa, el desglose de cada negocio para rehacer la cuenta); drivers, de company, dice cuánto mueve el valor cada supuesto y su rango simulable, y de property, el quiebre de cada variable de cada negocio —en qué valor deja de cerrar, con su holgura y el parámetro de simulate que lo mueve—; trade:<ref> trae ejecuciones, plan, adherencia y notas; stats:trading, las estadísticas del diario; note:<número>, una nota del cuaderno con su evidencia y si su predicción se cumplió; wealth:cash, la plata sin invertir y qué dejaría colocarla.",
  },
  {
    name: "simulate",
    title: "Simular con otros supuestos",
    description:
      "Recalcular con el motor del portal, sin guardar nada, hasta 8 escenarios: model valuation con ref company:<ticker> y crecimiento, margen EBIT, ROIC terminal o tasa de descuento en por ciento (valor por acción y precio/valor de cada escenario); model property con los números de los negocios de Configuración (cuántas casas pasan o casi pasan en Negocios y Renta, y cuáles entran y salen). Usalo en lugar de aproximar un valor a mano. Guías: simulate:valuation y simulate:property.",
  },
  {
    name: "refresh_accounts",
    title: "Actualizar las cuentas",
    description:
      "Pedir a IOL lo que falte de las cuentas de la familia —saldos, tenencias, movimientos, precios de renta fija, fondos y caución— y guardarlo. Sólo lee. Usalo si piden el dato de ahora o antes de proponer qué hacer con la plata; para una pregunta común alcanza lo guardado. Si responde in_progress, volvé a llamarlo; lo leído hace minutos no se pide de nuevo.",
  },
  {
    name: "request_order",
    title: "Preparar una orden",
    description:
      "Preparar en IOL una compra o venta (order), una caución colocadora (repo) o una suscripción o rescate de un fondo (fund_subscription, fund_redemption) en la cuenta de un titular. No la manda: IOL la valida y devuelve un enlace de un solo uso que vence en unos tres minutos, donde el titular la confirma. Usala sólo cuando el owner ya dijo qué quiere y está listo para abrir el enlace. Un requestId nuevo por orden. Guía: wealth:orders.",
  },
  {
    name: "list_orders",
    title: "Ver las órdenes",
    description:
      "Qué órdenes se pidieron por Torii en la cuenta de un titular y las operaciones que IOL tiene cargadas en los últimos siete días, con su estado. Usala después de que el titular confirme, y antes de volver a pedir una orden que no contestó.",
  },
  {
    name: "write_note",
    title: "Anotar en el cuaderno",
    description:
      "Agregar una nota al cuaderno del owner, que sólo agrega: observation, hypothesis (con prediction opcional: un campo numérico del sujeto, above o below un valor y una fecha; el portal la califica al vencer), decision (sólo lo que el owner decidió) u open_question (lo que el portal no pudo responder). subject es company:<TICKER>, property:<portal>.<código>, trade:<ref> o topic:<tema>. Usalo para recordar entre conversaciones; el owner lo lee en /cuaderno.",
  },
  {
    name: "prepare_change",
    title: "Preparar un cambio",
    description:
      "Ver, sin guardar, qué pasaría con un cambio a los números de los negocios de inmuebles (kind property_settings, con basis: en qué se apoya) o a una tesis de «Hoy» (kind property_thesis): el antes y el después, cuántas casas entran o salen, la revisión y previewHash. Es el paso previo obligatorio de apply_change. Guía: change:property.",
  },
  {
    name: "apply_change",
    title: "Guardar un cambio aprobado",
    description:
      "Guardar un cambio que prepare_change mostró y el owner aprobó: el mismo change entero, reason (por qué), revision y previewHash. Claude Code pide permiso al owner en cada llamada; sin nadie que apruebe, no se guarda. Si algo cambió desde la vista previa responde stale_preview y no guarda.",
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
