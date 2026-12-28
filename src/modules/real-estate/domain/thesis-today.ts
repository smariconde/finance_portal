import type { AreaEstimate } from "./avm-comparable";
import type { BestUse } from "./best-use";
import type { DealStress } from "./deal-stress";
import type { ListingCurrency, PropertyType } from "./listing-capture";
import type { ListingConfidence } from "./listing-confidence";
import { needsReview, type ListingQuality } from "./listing-quality";
import type { TitleMarks } from "./listing-title";
import type { DiscardReason, PortfolioStage } from "./listing-portfolio";
import type { ThesisDefinition } from "./real-estate-thesis";

/**
 * Lo que una tesis tiene hoy (`thesis-today-1.1.0`, `F13-17`). Sobre las
 * unidades en venta que entran en la tesis (tipo, barrio, rango):
 *
 * - **Pasa**: el caso de la tesis cierra en el escenario estricto de
 *   `deal-stress-2.0.0` (terminada al p50, obra +25 %). Una tesis que pide
 *   «el mejor uso» (`real-estate-thesis-1.1.0`) mira el negocio que más deja
 *   (`best-use-1.1.0`). Ordena por el margen
 *   que deja sobre el precio pedido, de mayor a menor.
 * - **Casi pasa**: no pasa, pero la baja que necesita para cerrar en el
 *   estricto es como mucho el umbral de la tesis. Ordena por la baja, de
 *   menor a mayor.
 * - Lo demás se **cuenta**: lo que pide una baja mayor, lo que no tiene caso
 *   (por motivo) y lo descartado.
 * - **Descartado**: una unidad con un aviso que el owner descartó no
 *   aparece, salvo que el precio de ese aviso haya bajado desde el descarte
 *   en la misma moneda: entonces vuelve marcada con la baja.
 * - **Verificar**: lo que pasa o casi pasa sin la ficha leída. Es lo único
 *   que el barrido puede ir a buscar (`listing-sweep-directives`).
 *
 * - **Revisar** (`1.2.0`, `F15-01`): una unidad con un motivo de
 *   `listing-quality-1.0.0` no pasa ni casi pasa, no va a «lo más cerca» ni
 *   se le pide al barrido como candidata: se cuenta.
 *
 * - **Lo más cerca** (`1.1.0`, `F13-21`): hasta tres de las que piden más baja,
 *   de menor a mayor, para cuando nada pasa. No se le piden al barrido.
 *
 * Ordena y cuenta; no recomienda.
 */
export const THESIS_TODAY_VERSION = "thesis-today-1.2.0";

export type DiscardMark = {
  readonly reason: DiscardReason | null;
  readonly at: string;
  /** El precio bajó desde el descarte: la unidad vuelve. */
  readonly returned: boolean;
  /** La baja desde el descarte, como fracción positiva; `null` si no bajó. */
  readonly drop: number | null;
};

export type ThesisUnit = {
  /** El aviso que representa a la unidad (`portal.id`). */
  readonly key: string;
  readonly unitKey: string;
  readonly members: readonly string[];
  readonly propertyType: PropertyType;
  readonly barrio: string | null;
  readonly address: string | null;
  readonly priceUsd: number;
  /** Los metros se estimaron por el lote (`lot-valuation-1.0.0`). */
  readonly areaEstimate?: AreaEstimate;
  readonly percentile: number | null;
  readonly daysListed: number;
  readonly daysListedAtMost: number | null;
  /** El estrés del caso de la tesis, o del mejor uso si la tesis lo pide. */
  readonly stress: DealStress;
  /** El mejor uso de la unidad (`best-use-1.1.0`), sea cual sea la tesis. */
  readonly bestUse: BestUse;
  readonly confidence: ListingConfidence;
  /** Con algún motivo, «Revisar» (`listing-quality-1.0.0`). */
  readonly quality: ListingQuality;
  readonly title: TitleMarks;
  /** La etapa en la cartera de algún aviso de la unidad, sin descartes. */
  readonly stage: Exclude<PortfolioStage, "discarded"> | null;
  readonly discard: DiscardMark | null;
};

type Computed = Extract<DealStress, { status: "computed" }>;

export type ThesisRow = ThesisUnit & {
  readonly stress: Computed;
  /** `(máximo estricto − precio) / precio`: positivo pasa, negativo pide baja. */
  readonly headroom: number;
};

export type ThesisToday = {
  readonly version: typeof THESIS_TODAY_VERSION;
  readonly passes: readonly ThesisRow[];
  readonly almost: readonly ThesisRow[];
  /** Hasta tres que piden más baja que el umbral, las más cercanas. */
  readonly nearest: readonly ThesisRow[];
  readonly counts: {
    /** Unidades que entran en la tesis, descartadas incluidas. */
    readonly matching: number;
    /** Con caso, pero piden más baja que el umbral. */
    readonly beyond: number;
    /** Sin caso calculable, por motivo de `deal-stress`. */
    readonly unavailable: Readonly<
      Partial<
        Record<Extract<DealStress, { status: "unavailable" }>["reason"], number>
      >
    >;
    /** Descartadas que no volvieron. */
    readonly discarded: number;
    /** En «Revisar»: no compiten (`listing-quality-1.0.0`). */
    readonly review: number;
  };
  /** Claves de aviso que pasan o casi pasan sin ficha, en el orden de la vista. */
  readonly verify: readonly string[];
};

/**
 * Si un aviso descartado vuelve: su precio de hoy es menor que el del
 * descarte, en la misma moneda. Otra moneda no se compara.
 */
export function discardReturn(input: {
  readonly atDiscard: {
    readonly amount: string;
    readonly currency: ListingCurrency;
  } | null;
  readonly now: {
    readonly amount: string;
    readonly currency: ListingCurrency;
  } | null;
}): { readonly returned: boolean; readonly drop: number | null } {
  const { atDiscard, now } = input;
  if (atDiscard === null || now === null || atDiscard.currency !== now.currency)
    return { returned: false, drop: null };
  const before = Number(atDiscard.amount);
  const after = Number(now.amount);
  if (!(before > 0) || !(after < before))
    return { returned: false, drop: null };
  return { returned: true, drop: 1 - after / before };
}

export function thesisToday(input: {
  readonly thesis: ThesisDefinition;
  /** Las unidades que ya entran en la tesis (`thesisMatches`). */
  readonly units: readonly ThesisUnit[];
}): ThesisToday {
  const passes: ThesisRow[] = [];
  const almost: ThesisRow[] = [];
  const unavailable: Partial<
    Record<Extract<DealStress, { status: "unavailable" }>["reason"], number>
  > = {};
  const beyond: ThesisRow[] = [];
  let discarded = 0;
  let review = 0;
  for (const unit of input.units) {
    if (unit.discard !== null && !unit.discard.returned) {
      discarded += 1;
      continue;
    }
    if (needsReview(unit.quality)) {
      review += 1;
      continue;
    }
    const { stress } = unit;
    if (stress.status === "unavailable") {
      unavailable[stress.reason] = (unavailable[stress.reason] ?? 0) + 1;
      continue;
    }
    const row: ThesisRow = {
      ...unit,
      stress,
      headroom: (stress.strict.maxPurchaseUsd - unit.priceUsd) / unit.priceUsd,
    };
    if (stress.passes) passes.push(row);
    else if (stress.requiredDrop <= input.thesis.almostWithin) almost.push(row);
    else beyond.push(row);
  }
  const byKey = (a: ThesisRow, b: ThesisRow) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  passes.sort((a, b) => b.headroom - a.headroom || byKey(a, b));
  const byDrop = (a: ThesisRow, b: ThesisRow) =>
    a.stress.requiredDrop - b.stress.requiredDrop || byKey(a, b);
  almost.sort(byDrop);
  beyond.sort(byDrop);
  return {
    version: THESIS_TODAY_VERSION,
    passes,
    almost,
    nearest: beyond.slice(0, 3),
    counts: {
      matching: input.units.length,
      beyond: beyond.length,
      unavailable,
      discarded,
      review,
    },
    verify: [...passes, ...almost]
      .filter((row) => row.confidence.missing.includes("detail_seen"))
      .map((row) => row.key),
  };
}
