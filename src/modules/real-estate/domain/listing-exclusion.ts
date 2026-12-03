import {
  NOT_PROPERTY_REASONS,
  SALE_OBJECT_VERSION,
  type NotPropertyReason,
  type SaleObjectSignal,
} from "./sale-object";

/**
 * Avisos que no son un dato de mercado (`listing-exclusion-1.0.0`, `F13-26`):
 * un fondo de comercio publicado como casa, un plan con cuotas por pagar, una
 * cesión de derechos. Una cadena append-only por aviso con dos bases:
 *
 * - `owner`: excluye con un motivo cerrado, o lo vuelve a incluir. Gana
 *   siempre, también sobre una propuesta posterior.
 * - `rule`: `sale-object-1.0.0` propone, desde la ficha, con la frase que la
 *   disparó; una ficha posterior sin frase la retira. Una propuesta nunca
 *   excluye sola.
 *
 * Nunca se borra: las revisiones del aviso son append-only y un aviso
 * borrado volvería con el próximo barrido. Excluir es distinto de descartar
 * (`listing-portfolio-1.1.0`): descartar es «no me interesa» y la casa sigue
 * siendo mercado; excluir la saca del modelo, las unidades y los casos.
 */
export const LISTING_EXCLUSION_VERSION = "listing-exclusion-1.0.0";

export const EXCLUSION_REASONS = [...NOT_PROPERTY_REASONS, "other"] as const;

export type ExclusionReason = (typeof EXCLUSION_REASONS)[number];

export type ExclusionEntry =
  | {
      readonly basis: "owner";
      readonly decision: "exclude";
      readonly reason: ExclusionReason;
      readonly decidedAt: string;
    }
  | {
      readonly basis: "owner";
      readonly decision: "include";
      readonly decidedAt: string;
    }
  | {
      readonly basis: "rule";
      readonly decision: "propose";
      readonly reason: NotPropertyReason;
      readonly phrase: string;
      readonly ruleVersion: string;
      readonly decidedAt: string;
    }
  | {
      readonly basis: "rule";
      readonly decision: "clear";
      readonly ruleVersion: string;
      readonly decidedAt: string;
    };

export type ExclusionProposal = {
  readonly reason: NotPropertyReason;
  readonly phrase: string;
  readonly proposedAt: string;
};

/**
 * Lo que vale hoy para un aviso. `null` cuando nadie dijo nada. `kept` es el
 * owner diciendo que sí es una venta: la propuesta que hubiera queda a la
 * vista pero no se vuelve a ofrecer.
 */
export type ExclusionState =
  | {
      readonly status: "excluded";
      readonly reason: ExclusionReason;
      readonly decidedAt: string;
      readonly proposal: ExclusionProposal | null;
    }
  | {
      readonly status: "proposed";
      readonly proposal: ExclusionProposal;
    }
  | {
      readonly status: "kept";
      readonly decidedAt: string;
      readonly proposal: ExclusionProposal | null;
    };

/** La última entrada de cada base, que es todo lo que el estado necesita. */
export type LatestExclusionEntries = {
  readonly owner: Extract<ExclusionEntry, { basis: "owner" }> | null;
  readonly rule: Extract<ExclusionEntry, { basis: "rule" }> | null;
};

export function exclusionStateOf(
  latest: LatestExclusionEntries,
): ExclusionState | null {
  const proposal: ExclusionProposal | null =
    latest.rule?.decision === "propose"
      ? {
          reason: latest.rule.reason,
          phrase: latest.rule.phrase,
          proposedAt: latest.rule.decidedAt,
        }
      : null;
  if (latest.owner?.decision === "exclude")
    return {
      status: "excluded",
      reason: latest.owner.reason,
      decidedAt: latest.owner.decidedAt,
      proposal,
    };
  if (latest.owner?.decision === "include")
    return { status: "kept", decidedAt: latest.owner.decidedAt, proposal };
  return proposal === null ? null : { status: "proposed", proposal };
}

/**
 * La entrada de regla que una captura escribe, o `null`. `signal` es
 * `undefined` cuando la captura no evaluó el texto (una tarjeta sin frase en
 * el título, una extensión vieja): eso no retira nada. `null` es una ficha
 * leída sin frase, que retira una propuesta vigente.
 */
export function planRuleEntry(
  current: LatestExclusionEntries["rule"],
  signal: SaleObjectSignal | null | undefined,
  observedAt: string,
): Extract<ExclusionEntry, { basis: "rule" }> | null {
  if (signal === undefined) return null;
  if (signal === null)
    return current?.decision === "propose"
      ? {
          basis: "rule",
          decision: "clear",
          ruleVersion: SALE_OBJECT_VERSION,
          decidedAt: observedAt,
        }
      : null;
  if (
    current?.decision === "propose" &&
    current.reason === signal.reason &&
    current.phrase === signal.phrase
  )
    return null;
  return {
    basis: "rule",
    decision: "propose",
    reason: signal.reason,
    phrase: signal.phrase,
    ruleVersion: SALE_OBJECT_VERSION,
    decidedAt: observedAt,
  };
}

/**
 * `false` cuando la decisión del owner ya es la vigente. Un «sí es una venta»
 * sin decisión previa se guarda: es lo que descarta una propuesta, ahora y
 * para las que vengan.
 */
export function ownerEntryChanges(
  current: LatestExclusionEntries["owner"],
  next: Extract<ExclusionEntry, { basis: "owner" }>,
): boolean {
  if (current === null) return true;
  if (current.decision !== next.decision) return true;
  return (
    current.decision === "exclude" &&
    next.decision === "exclude" &&
    current.reason !== next.reason
  );
}
