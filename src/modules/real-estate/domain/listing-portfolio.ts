import { z } from "zod";

import { REMODEL_SCOPES, type RemodelScope } from "./deal-parameters";
import type { Condition } from "./listing-capture";

/**
 * La cartera del owner (`F13-10`, ADR 0089 Decisión 11): los avisos que él
 * sigue, con su etapa, y las notas de las visitas que hizo. Vive en
 * `re_portfolio`, append-only por aviso; nada se borra ni se reescribe.
 *
 * Una entrada es de dos clases:
 *
 * - `stage`: en qué está el owner con ese aviso. Vale la última; sin ninguna
 *   y sin visitas, el aviso no está en la cartera. Con visitas y sin etapa,
 *   la etapa leída es `visited`.
 * - `visit`: lo que el owner vio en una visita —humedad, estructura,
 *   instalaciones, orientación, ruido—, cada rubro `null` si no lo miró, más
 *   un alcance de obra elegido por él (o `null`) y notas en texto plano.
 *
 * El alcance que sugiere la visita (`visit-remodel-scope-1.1.0`) lo usan los
 * casos de vivir y de remodelar; la regla está abajo.
 *
 * Desde `1.2.0` (`F15-19`) hay una tercera clase, `scope`: la obra que el owner
 * elige sin haber ido —por las fotos o lo que le contaron—, o `null` para
 * volver a la automática. No pone el aviso en la cartera ni cuenta como visita.
 *
 * Desde `1.1.0` (`F13-17`) descartar puede llevar un motivo de un conjunto
 * cerrado. El precio de ese momento no se guarda: es el de la última
 * revisión del aviso antes del descarte, y un aviso descartado vuelve a
 * «Hoy» sólo si su precio bajó desde ahí (`thesis-today-1.0.0`).
 */
export const LISTING_PORTFOLIO_VERSION = "listing-portfolio-1.2.0";
export const VISIT_REMODEL_SCOPE_VERSION = "visit-remodel-scope-1.1.0";
/** La obra elegida sin visita (`F15-19`). */
export const OWNER_REMODEL_SCOPE_VERSION = "owner-remodel-scope-1.0.0";

export const PORTFOLIO_STAGES = [
  "following",
  "visited",
  "negotiating",
  "purchased",
  "discarded",
] as const;
export type PortfolioStage = (typeof PORTFOLIO_STAGES)[number];

/** Por qué el owner descarta un aviso: precio, ubicación, estado, distribución, tamaño u otro. */
export const DISCARD_REASONS = [
  "price",
  "location",
  "condition",
  "layout",
  "size",
  "other",
] as const;
export type DiscardReason = (typeof DISCARD_REASONS)[number];

export const HUMIDITY_LEVELS = ["none", "minor", "severe"] as const;
export type Humidity = (typeof HUMIDITY_LEVELS)[number];

export const STRUCTURE_LEVELS = [
  "sound",
  "minor_cracks",
  "compromised",
] as const;
export type Structure = (typeof STRUCTURE_LEVELS)[number];

export const INSTALLATION_LEVELS = ["current", "dated"] as const;
export type Installations = (typeof INSTALLATION_LEVELS)[number];

/** Hacia dónde da el frente principal (living o contrafrente con más luz). */
export const ORIENTATIONS = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export const NOISE_LEVELS = ["low", "moderate", "high"] as const;
export type Noise = (typeof NOISE_LEVELS)[number];

export const VISIT_NOTES_MAX_LENGTH = 500;

export type VisitNote = {
  readonly visitedOn: string;
  readonly humidity: Humidity | null;
  readonly structure: Structure | null;
  readonly installations: Installations | null;
  readonly orientation: Orientation | null;
  readonly noise: Noise | null;
  /** El alcance que el owner eligió; pisa la regla. */
  readonly chosenScope: RemodelScope | null;
  readonly notes: string | null;
};

export type PortfolioEntryInput =
  | {
      readonly kind: "stage";
      readonly stage: PortfolioStage;
      /** Sólo al descartar; `null` sin motivo (y en las filas de `1.0.0`). */
      readonly discardReason?: DiscardReason | null;
    }
  | ({ readonly kind: "visit" } & VisitNote)
  /** La obra elegida sin visita; `null` vuelve a la automática. */
  | { readonly kind: "scope"; readonly chosenScope: RemodelScope | null };

export type PortfolioEntry = {
  readonly sequence: number;
  readonly recordedAt: string;
} & PortfolioEntryInput;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/u)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "invalid_date");

const plainText = z
  .string()
  .max(VISIT_NOTES_MAX_LENGTH)
  .refine(
    (value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value),
    "control_char",
  )
  .transform((value) => {
    const trimmed = value.trim().replace(/[ \t]+/gu, " ");
    return trimmed === "" ? null : trimmed;
  });

const listing = z.string().min(3).max(96);

/** Lo que la Server Action acepta: un esquema cerrado por clase. */
export const portfolioRequestSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("stage"),
      listing,
      stage: z.enum(PORTFOLIO_STAGES),
      discardReason: z.enum(DISCARD_REASONS).nullable().default(null),
    })
    .strict()
    .refine(
      (value) => value.discardReason === null || value.stage === "discarded",
      { message: "reason_without_discard", path: ["discardReason"] },
    ),
  z
    .object({
      kind: z.literal("visit"),
      listing,
      visitedOn: isoDate,
      humidity: z.enum(HUMIDITY_LEVELS).nullable(),
      structure: z.enum(STRUCTURE_LEVELS).nullable(),
      installations: z.enum(INSTALLATION_LEVELS).nullable(),
      orientation: z.enum(ORIENTATIONS).nullable(),
      noise: z.enum(NOISE_LEVELS).nullable(),
      chosenScope: z.enum(REMODEL_SCOPES).nullable(),
      notes: plainText,
    })
    .strict(),
  z
    .object({
      kind: z.literal("scope"),
      listing,
      chosenScope: z.enum(REMODEL_SCOPES).nullable(),
    })
    .strict(),
]);

export type PortfolioRequest = z.output<typeof portfolioRequestSchema>;

export type PortfolioState = {
  readonly version: typeof LISTING_PORTFOLIO_VERSION;
  /** `null`: el aviso no está en la cartera. */
  readonly stage: PortfolioStage | null;
  /** Si la etapa se eligió o se lee de que hubo una visita. */
  readonly stageBasis: "chosen" | "visit" | null;
  /** Cuándo se eligió la etapa vigente. */
  readonly stageSince: string | null;
  /** El motivo del descarte vigente; `null` sin descarte o sin motivo. */
  readonly discardReason: DiscardReason | null;
  /** Visitas de la más reciente a la más vieja; el mismo día, la última cargada primero. */
  readonly visits: readonly (VisitNote & {
    readonly sequence: number;
    readonly recordedAt: string;
  })[];
  /** La última obra elegida sin visita; con `scope` nulo, volvió a la automática. */
  readonly scopeChoice: ScopeChoice | null;
  readonly entries: number;
};

export type ScopeChoice = {
  readonly scope: RemodelScope | null;
  readonly recordedAt: string;
};

/** Lee la cartera de un aviso en el orden en que se cargó. */
export function foldPortfolio(
  entries: readonly PortfolioEntry[],
): PortfolioState {
  const ordered = [...entries].sort((a, b) => a.sequence - b.sequence);
  let stage: PortfolioStage | null = null;
  let stageSince: string | null = null;
  let discardReason: DiscardReason | null = null;
  let scopeChoice: ScopeChoice | null = null;
  const visits: (VisitNote & { sequence: number; recordedAt: string })[] = [];
  for (const entry of ordered) {
    if (entry.kind === "stage") {
      stage = entry.stage;
      stageSince = entry.recordedAt;
      discardReason =
        entry.stage === "discarded" ? (entry.discardReason ?? null) : null;
    } else if (entry.kind === "scope") {
      scopeChoice = { scope: entry.chosenScope, recordedAt: entry.recordedAt };
    } else {
      visits.push({
        sequence: entry.sequence,
        recordedAt: entry.recordedAt,
        visitedOn: entry.visitedOn,
        humidity: entry.humidity,
        structure: entry.structure,
        installations: entry.installations,
        orientation: entry.orientation,
        noise: entry.noise,
        chosenScope: entry.chosenScope,
        notes: entry.notes,
      });
    }
  }
  visits.sort((a, b) =>
    a.visitedOn === b.visitedOn
      ? b.sequence - a.sequence
      : a.visitedOn < b.visitedOn
        ? 1
        : -1,
  );
  const stageBasis =
    stage !== null ? "chosen" : visits.length > 0 ? "visit" : null;
  return {
    version: LISTING_PORTFOLIO_VERSION,
    stage: stage ?? (visits.length > 0 ? "visited" : null),
    stageBasis,
    stageSince,
    discardReason,
    visits,
    scopeChoice,
    entries: ordered.length,
  };
}

/**
 * `true` si la entrada no cambia nada: la misma etapa elegida otra vez (y, al
 * descartar, el mismo motivo). Una obra elegida se guarda siempre: la decisión
 * es de la casa y la vigente puede estar en otro aviso de la unidad.
 */
export function isRedundantPortfolioEntry(
  state: PortfolioState,
  input: PortfolioEntryInput,
): boolean {
  return (
    input.kind === "stage" &&
    state.stageBasis === "chosen" &&
    state.stage === input.stage &&
    (input.stage !== "discarded" ||
      state.discardReason === (input.discardReason ?? null))
  );
}

// ── Alcance de obra desde la visita ─────────────────────────────────────────

export type VisitScopeReason =
  | "structure_compromised"
  | "humidity_severe"
  | "structure_minor_cracks"
  | "humidity_minor"
  | "installations_dated"
  | "all_sound";

export type VisitScope =
  | {
      readonly version: typeof VISIT_REMODEL_SCOPE_VERSION;
      readonly scope: RemodelScope;
      /** `owner`: lo eligió él; `visit_rule`: lo propuso la regla. */
      readonly basis: "owner" | "visit_rule";
      readonly visitedOn: string;
      readonly reasons: readonly VisitScopeReason[];
    }
  | {
      /** Elegida sin visita (`F15-19`). */
      readonly version: typeof OWNER_REMODEL_SCOPE_VERSION;
      readonly scope: RemodelScope;
      readonly basis: "owner";
      readonly chosenAt: string;
    };

const RANK: Record<RemodelScope, number> = {
  finishes: 0,
  systems: 1,
  full: 2,
};

/**
 * El alcance que pide el estado publicado: cocina y baños si se publica «a
 * reciclar», y si no un lavado de cara. La visita o el owner lo suben.
 */
export function publishedConditionScope(condition: Condition): RemodelScope {
  return condition === "to_renovate" ? "systems" : "finishes";
}

/**
 * `visit-remodel-scope-1.1.0`: el alcance de obra que sugiere la visita más
 * reciente.
 *
 * - Estructura comprometida o humedad grave → a fondo (`full`).
 * - Fisuras menores, humedad leve o instalaciones viejas → al menos
 *   cocina, baños e instalaciones (`systems`).
 * - Los tres rubros que deciden la obra (humedad, estructura, instalaciones)
 *   vistos y sanos → terminaciones (`finishes`).
 *
 * Si alguno de los tres no se miró, la visita sólo puede **subir** el
 * alcance que pide el estado publicado, nunca bajarlo: no haber visto la
 * humedad no prueba que no haya. Orientación y ruido no mueven la obra; se
 * guardan para el owner. Un alcance elegido por el owner pisa la regla.
 * Sin visitas, `null`: los casos usan el estado publicado. `1.1.0` (`F13-30`)
 * parte de un lavado de cara salvo que el aviso se publique «a reciclar».
 */
export function visitRemodelScope(
  visits: PortfolioState["visits"],
  condition: Condition,
): VisitScope | null {
  const latest = visits[0];
  if (latest === undefined) return null;
  const base = {
    version: VISIT_REMODEL_SCOPE_VERSION,
    visitedOn: latest.visitedOn,
  } as const;
  if (latest.chosenScope !== null)
    return { ...base, scope: latest.chosenScope, basis: "owner", reasons: [] };

  const reasons: VisitScopeReason[] = [];
  if (latest.structure === "compromised") reasons.push("structure_compromised");
  if (latest.humidity === "severe") reasons.push("humidity_severe");
  if (reasons.length > 0)
    return { ...base, scope: "full", basis: "visit_rule", reasons };

  if (latest.structure === "minor_cracks")
    reasons.push("structure_minor_cracks");
  if (latest.humidity === "minor") reasons.push("humidity_minor");
  if (latest.installations === "dated") reasons.push("installations_dated");
  const allSeen =
    latest.structure !== null &&
    latest.humidity !== null &&
    latest.installations !== null;

  let ruled: RemodelScope | null;
  if (reasons.length > 0) ruled = "systems";
  else if (allSeen) {
    ruled = "finishes";
    reasons.push("all_sound");
  } else ruled = null;

  const published = publishedConditionScope(condition);
  if (ruled === null) return null;
  if (allSeen) return { ...base, scope: ruled, basis: "visit_rule", reasons };
  // Sin ver los tres rubros, la visita sólo sube el alcance publicado.
  if (RANK[ruled] <= RANK[published]) return null;
  return { ...base, scope: ruled, basis: "visit_rule", reasons };
}

/**
 * La obra de los casos (`owner-remodel-scope-1.0.0`, `F15-19`): la que el owner
 * eligió a mano pisa todo hasta que la cambie, vuelva a la automática o anote
 * después una visita con otra obra elegida. Una visita posterior que no elige
 * obra no la pisa: el owner decidió y la regla sólo sugiere. Volver a la
 * automática olvida también la obra elegida en una visita anterior, y deja la
 * regla sobre lo que la visita vio.
 */
export function remodelScopeDecision(
  visits: PortfolioState["visits"],
  choice: ScopeChoice | null,
  condition: Condition,
): VisitScope | null {
  const latest = visits[0];
  const chosenInVisit = latest !== undefined && latest.chosenScope !== null;
  if (
    choice === null ||
    (chosenInVisit && latest.recordedAt > choice.recordedAt)
  )
    return visitRemodelScope(visits, condition);
  if (choice.scope !== null)
    return {
      version: OWNER_REMODEL_SCOPE_VERSION,
      scope: choice.scope,
      basis: "owner",
      chosenAt: choice.recordedAt,
    };
  return visitRemodelScope(
    visits.map((visit) => ({ ...visit, chosenScope: null })),
    condition,
  );
}
