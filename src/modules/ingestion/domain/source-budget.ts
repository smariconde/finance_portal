import { z } from "zod";

import { utcTimestampSchema } from "@/modules/temporal/domain/temporal-version";

import { sourceIdSchema } from "./source-registry-entry";

/**
 * Presupuesto diario y kill switch por fuente (ADR 0020).
 *
 * El presupuesto por corrida de `egress-fetch.ts` acota **un proceso**: cada
 * comando arranca con su techo entero, así que dos seguidos son dos techos y
 * nada acota un día. Lo que se protege acá es la cuota de la fuente, que es de
 * la fuente y no del proceso (`TM-10`), y por eso el contador vive en
 * PostgreSQL y lo comparten el backfill y los comandos manuales.
 *
 * Son dos controles distintos a propósito:
 *
 * - el **presupuesto** responde «¿cuántas llamadas más tolera hoy?» y se repone
 *   solo al cambiar el día;
 * - el **kill switch** responde «¿se puede hablar con esta fuente?» y sólo lo
 *   cambia el owner.
 *
 * Ninguno reemplaza al otro: agotar el día es una condición que pasa, y frenar
 * una fuente es una decisión que se toma.
 */
export const SOURCE_BUDGET_POLICY_VERSION = "source-budget-1.0.0";

/**
 * Topes diarios declarados, de la matriz de cuotas
 * (`docs/data/provider-use-matrix.md`). Son hard caps internos, no metas: el de
 * la SEC cubre un barrido del universo medido en 1.194 requests más el trabajo
 * manual del mismo día, y subirlo es un diff revisable.
 *
 * Una fuente que no figura acá no tiene presupuesto y se niega. La allowlist de
 * egress concede alcanzabilidad; el presupuesto concede cuota, y ninguno de los
 * dos se deduce del otro.
 */
export const SOURCE_DAILY_REQUEST_BUDGETS: Readonly<Record<string, number>> =
  Object.freeze({
    "logo-dev": 600,
    "sec-edgar": 2000,
    "datahub-sp500-pddl": 10,
    // Una request por security para cinco años. El tope cubre el universo
    // entero (503) más margen de reintentos en el mismo día, y Yahoo no publica
    // cuota, así que el número es una decisión de prudencia nuestra y no el eco
    // de un límite publicado (ADR 0026).
    "yahoo-finance": 700,
    // Una request por emisor trae su registro entero (ADR 0027). Diez por día
    // cubren varias corridas de prueba y dejan fuera cualquier bucle.
    "comafi-cedear": 10,
    "caja-valores-cedear": 10,
    // La primera descarga del set declarado son ~88 requests y el catálogo 9;
    // una actualización, 35 (ADR 0065). 300 cubren la primera vuelta, una
    // repetición y varias actualizaciones el mismo día.
    "bcra-monetarias-v4": 300,
    // La primera descarga de las cuatro monedas son 30 páginas y el maestro 1;
    // una actualización, 5 (ADR 0067). 100 cubren dos primeras vueltas y varias
    // actualizaciones el mismo día.
    "bcra-cambiarias-v1": 100,
    // One official workbook per manual run; ten permit checking revisions.
    "bcra-itcrm-xlsx": 10,
    // One verified release needs its publication page and its workbook.
    "bcra-rem-release": 10,
    // Cinco series declaradas; una primera carga y varias revisiones manuales.
    "argentina-series-tiempo": 50,
    // El INDEC no publica su cuota (la FAQ remite a los términos, que no la
    // dicen). Sesenta cubren la primera carga de los servicios declarados y
    // varias vueltas; se revisa con el primer 429 (ADR 0069).
    "indec-api": 60,
    // Riesgo país (ADR 0080): la historia entera en un pedido, una vez por día
    // de Buenos Aires al abrir la página; diez dejan lugar a corridas a mano.
    "ambito-riesgo-pais": 10,
    "ambito-riesgo-pais-cotizacion": 24,
    // Tasa libre de riesgo en EUR (ADR 0087): una request por valuación de un
    // emisor que reporta en EUR, sólo si la release guardada no tiene el día.
    "ecb-data-portal": 20,
    // Consenso de analistas (ADR 0083): un pedido por ticker, al abrir su
    // valuación una vez por día de Nueva York; es la cuota del plan gratis.
    "alpha-vantage": 25,
    fred: 8,
    "bcra-calendario-informes": 2,
    // Soja (ADR 0071): cada corrida pide la historia entera en una request por
    // serie —dos en el Ministerio, que concilia—. Veinte cubren la actualización
    // al abrir y varias corridas a mano el mismo día.
    "bcr-cac-pizarra": 20,
    "bna-fx": 20,
    "magyp-estimaciones": 20,
    "magyp-datos-abiertos": 20,
    // Cuatro páginas por corrida (ADR 0032). Veinte por día cubren cinco
    // corridas, que es el tope de la matriz de uso, y dejan fuera cualquier bucle.
    "damodaran-current-data": 20,
    // Schwab (ADR 0076). No publica cuota diaria; fuentes secundarias reportan
    // 120 requests por minuto. El token se pide al conectar y cada 30 minutos
    // de uso. Medido en `F11-04`: una lectura de la cuenta son cuatro pedidos,
    // y con la página abierta todo el día (`schwab-live-cadence-1.0.0`) son
    // ~2.400 de cuenta y ~1.800 de cotizaciones (decisión del owner).
    "schwab-oauth": 100,
    "schwab-trader": 3000,
    "schwab-marketdata": 2000,
    // IOL (ADR 0093): 800 pedidos por día entre todas las cuentas. El tarifario
    // da 25.000 por mes sin cargo y 31 días al máximo son 24.800. Las
    // cuentas van por el MCP, con el token cada 15 minutos de uso; la API queda
    // para la renta fija, cuando alguien se conecta a mano.
    "iol-mcp-oauth": 100,
    "iol-mcp": 420,
    // Órdenes para validar (`F16-13`): una por pedido del agente.
    "iol-mcp-orders": 30,
    "iol-oauth": 30,
    "iol-api": 220,
    // CAFCI (ADR 0093): una planilla de 900 KB por día y sus reintentos.
    "cafci-planilla": 6,
    // CNV y FIX (`F16-06`): 25 emisores por semana. La primera carga son 25 índices
    // y unos 145 balances; después, casi sólo los índices.
    "cnv-emisoras": 260,
    "fix-scr": 40,
    // Ahorros (ADR 0094): no sale a la red, cuenta cada lectura que manda la
    // extensión. Lee a lo sumo una vez por hora; 60 dejan lugar a los reintentos.
    "balanz-ahorros": 60,
    // ADR 0033: las 16 ambiguas de la muestra del gate con los tres escalones
    // y una repetición con búsqueda son 96 llamadas en el peor caso. El gasto
    // en dólares tiene su propio tope (`ai-spend`), que suele mandar antes.
    openrouter: 100,
    // Un tercio de lo que el plan gratuito da por día (1.000 por mes).
    tavily: 10,
    // El MCP del owner (ADR 0078) no sale a la red: cuenta cada pedido a `/mcp`
    // para que un loop del asistente no agote la Function ni la transferencia
    // de Neon. Cada herramienta son dos o tres pedidos; dos mil cubren un
    // día entero de un agente trabajando (`F15-27`). Los bytes los acota
    // `mcp-transfer-budget`.
    "portal-mcp": 2_000,
    // Las escrituras del MCP (ADR 0091, sección 10): hoy las notas del
    // cuaderno (`F14-05`). Cuarenta por día alcanzan para una semana de
    // conversaciones; su kill switch deja el MCP de sólo lectura sin deploy.
    "portal-mcp-write": 40,
    // La captura de inmuebles (ADR 0089) tampoco sale a la red: cuenta cada
    // pedido de la extensión a `/api/inmuebles/captura`. Un pedido trae hasta
    // 50 avisos (dos listados de Remax), así que 300 son 15.000 filas por día
    // como mucho: lo que un día de mirar avisos no alcanza.
    "inmuebles-captura": 300,
    // La evaluación de inmuebles (`F15-03`) no sale a la red: cuenta cada corrida,
    // que lee el mercado entero. Un día normal son dos o tres; 24 frenan un
    // bucle sin trabar un día de muchas decisiones del owner.
    "inmuebles-evaluacion": 24,
    // Alertas por Telegram (ADR 0092): un mensaje por corrida con novedades, y
    // hay a lo sumo una corrida por barrido o decisión del owner. 12 frenan un
    // bucle sin perder un día normal (dos barridos y algunas decisiones).
    "telegram-bot": 12,
    // Ubicación de los avisos (`F13-06`). Georef responde hasta 1.000
    // direcciones por pedido: diez pedidos cubren un día de capturas con
    // holgura. IDECOR es un pedido por punto nuevo más la capa cada 30 días;
    // 364 avisos fueron 364 consultas de parcela en la medición, así que 600
    // por día cubren un barrido y la carga inicial sin sobrecargarlo. Los
    // barrios son un archivo cada 30 días.
    "georef-ar": 10,
    "idecor-geoserver": 600,
    "cordoba-gobierno-abierto": 4,
  });

/** Tabla de topes declarados. Los tests inyectan la suya; el runtime usa la de arriba. */
export type DeclaredDailyBudgets = Readonly<Record<string, number>>;

export function declaredDailyBudget(
  sourceId: string,
  budgets: DeclaredDailyBudgets = SOURCE_DAILY_REQUEST_BUDGETS,
): number | null {
  return budgets[sourceId] ?? null;
}

export const sourceControlStatusSchema = z.enum(["enabled", "disabled"]);

export type SourceControlStatus = z.infer<typeof sourceControlStatusSchema>;

const actorSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:@/-]{1,128}$/u);

const reasonSchema = z.string().trim().min(3).max(240);

/**
 * Estado operativo vigente de una fuente. Append-only con `superseded_at`: el
 * estado actual es la fila abierta y las anteriores son la historia de quién
 * cambió qué y por qué (`TM-16`).
 *
 * No vive en `source_registry` porque esa tabla es un documento **declarado** que
 * `syncDeclaredSourceRegistry` reescribe desde la constante del código: una
 * decisión operativa ahí duraría hasta el próximo comando.
 */
export const sourceControlSchema = z
  .object({
    controlId: z.uuid(),
    sourceId: sourceIdSchema,
    status: sourceControlStatusSchema,
    /**
     * Tope operativo del día. Sólo puede **bajar** el declarado en código: subir
     * la cuota es un cambio revisable, no una palanca de runtime.
     */
    dailyRequestLimit: z.number().int().min(0).max(1_000_000).nullable(),
    /**
     * Tope de gasto del día en nanodólares, para las fuentes que cobran por
     * llamada (ADR 0033). Igual que el de requests, sólo puede bajar el
     * declarado en código.
     */
    dailySpendLimitNanoUsd: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .nullable()
      .default(null),
    reason: reasonSchema,
    actor: actorSchema,
    recordedAt: utcTimestampSchema,
    supersededAt: utcTimestampSchema.nullable(),
  })
  .superRefine((control, context) => {
    if (
      control.supersededAt !== null &&
      Date.parse(control.supersededAt) < Date.parse(control.recordedAt)
    ) {
      context.addIssue({
        code: "custom",
        path: ["supersededAt"],
        message: "supersededAt must not precede recordedAt.",
      });
    }
  });

export type SourceControl = z.infer<typeof sourceControlSchema>;

/** Día del presupuesto: fecha UTC. El reloj llega inyectado, nunca `Date.now()`. */
export function budgetDayOf(instant: string): string {
  const at = Date.parse(instant);

  if (Number.isNaN(at)) {
    throw new TypeError("A budget day needs a valid instant.");
  }

  return new Date(at).toISOString().slice(0, 10);
}

/** Instante en que el presupuesto se repone: las 00:00Z del día siguiente. */
export function nextBudgetDayStart(instant: string): string {
  const at = Date.parse(instant);

  if (Number.isNaN(at)) {
    throw new TypeError("A budget day needs a valid instant.");
  }

  const midnight = Date.UTC(
    new Date(at).getUTCFullYear(),
    new Date(at).getUTCMonth(),
    new Date(at).getUTCDate() + 1,
  );

  return new Date(midnight).toISOString();
}

/**
 * Tope que rige hoy. Una fuente deshabilitada tiene tope cero, y una sin
 * presupuesto declarado no tiene tope alguno: las dos se niegan, por motivos
 * distintos que el veredicto distingue.
 */
export function resolveEffectiveDailyLimit(
  sourceId: string,
  control: SourceControl | null,
  budgets: DeclaredDailyBudgets = SOURCE_DAILY_REQUEST_BUDGETS,
): number | null {
  const declared = declaredDailyBudget(sourceId, budgets);

  if (declared === null) {
    return null;
  }

  if (control?.status === "disabled") {
    return 0;
  }

  const requested = control?.dailyRequestLimit;

  return requested === undefined || requested === null
    ? declared
    : Math.min(declared, requested);
}

export const sourceBudgetStateSchema = z.object({
  sourceId: sourceIdSchema,
  /** Fecha UTC del contador. */
  day: z.iso.date(),
  used: z.number().int().min(0),
  declaredLimit: z.number().int().min(0).nullable(),
  effectiveLimit: z.number().int().min(0).nullable(),
  control: sourceControlSchema.nullable(),
});

export type SourceBudgetState = z.infer<typeof sourceBudgetStateSchema>;

export type SourceRequestVerdict =
  | {
      readonly status: "allowed";
      readonly used: number;
      readonly remaining: number;
    }
  /** El owner frenó la fuente. */
  | { readonly status: "source_disabled"; readonly reason: string }
  /** La fuente no tiene presupuesto declarado: fail closed. */
  | { readonly status: "budget_undeclared" }
  | {
      readonly status: "daily_budget_exhausted";
      readonly limit: number;
      readonly used: number;
      /** Cuándo se repone el contador. */
      readonly resumesAt: string;
    };

/**
 * Si el presupuesto cubre `requests` llamadas más. Con 1 responde por la próxima
 * llamada; con el peor caso de una empresa, por la reserva que el backfill hace
 * antes de empezarla.
 *
 * Es una decisión pura sobre un estado ya leído. El consumo real lo hace el
 * almacén en una sola sentencia atómica: entre esta lectura y esa escritura
 * puede pasar otro proceso, y el que decide es el almacén.
 */
export function admitSourceRequests(
  state: SourceBudgetState,
  requests: number,
  now: string,
): SourceRequestVerdict {
  if (state.control?.status === "disabled") {
    return { status: "source_disabled", reason: state.control.reason };
  }

  if (state.declaredLimit === null || state.effectiveLimit === null) {
    return { status: "budget_undeclared" };
  }

  const remaining = state.effectiveLimit - state.used;

  return remaining >= requests
    ? { status: "allowed", used: state.used, remaining }
    : {
        status: "daily_budget_exhausted",
        limit: state.effectiveLimit,
        used: state.used,
        resumesAt: nextBudgetDayStart(now),
      };
}

/** Mensaje estable de una negativa, el mismo en el error y en un comando. */
export function describeSourceRefusal(
  sourceId: string,
  verdict: Exclude<SourceRequestVerdict, { status: "allowed" }>,
): string {
  switch (verdict.status) {
    case "source_disabled":
      return `Source ${sourceId} is disabled: ${verdict.reason}.`;
    case "budget_undeclared":
      return `Source ${sourceId} has no declared daily request budget.`;
    case "daily_budget_exhausted":
      return `The daily budget of ${verdict.limit} requests for ${sourceId} is spent (${verdict.used} used); it resets at ${verdict.resumesAt}.`;
  }
}

/** Una salida que el presupuesto o el kill switch negaron, con su código. */
export class SourceRequestRefusedError extends Error {
  readonly sourceId: string;
  readonly code: Exclude<SourceRequestVerdict["status"], "allowed">;
  /** Cuándo se repone el contador; `null` si no es cuestión de esperar. */
  readonly resumesAt: string | null;

  constructor(
    sourceId: string,
    verdict: Exclude<SourceRequestVerdict, { status: "allowed" }>,
  ) {
    super(describeSourceRefusal(sourceId, verdict));
    this.name = "SourceRequestRefusedError";
    this.sourceId = sourceId;
    this.code = verdict.status;
    this.resumesAt =
      verdict.status === "daily_budget_exhausted" ? verdict.resumesAt : null;
  }
}
