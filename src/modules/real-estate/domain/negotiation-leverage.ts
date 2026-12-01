import type { AvmBand } from "./avm-comparable";
import type { Staleness, UnitHistory } from "./listing-price-history";
import type { FrozenCase, NegotiationCase } from "./negotiation-log";

/**
 * Rango de oferta, punto de retirada y palancas de un aviso
 * (`negotiation-leverage-1.0.0`, `F13-09`; modelo §12). Son cifras con su
 * origen, en dólares enteros: no hay guion ni mensajes.
 *
 * Decisiones del owner (2026-12-01) con la tabla medida en Production —638
 * unidades de venta activas; 149 pedían ya debajo del p25 de su banda, y el
 * máximo del flip caía debajo del p25 en 501 de 522—:
 *
 * - **Rango** de `min(p25, precio × 0,90)` a `min(p50, precio)`. Un aviso que
 *   pide en el p25 o debajo va del 90 % al 100 % de lo que pide, marcado
 *   (`askingBelowP25`): el rango literal «del p25 al precio» quedaba
 *   invertido. La baja ya observada es una palanca y no se resta.
 * - **Retirada** `min(p50, precio, máximo del caso elegido)`. Si el caso
 *   queda debajo del inicio del rango, se marca con la diferencia
 *   (`caseBelowRange`); el rango no se mueve. Sin caso elegido es
 *   `min(p50, precio)` y lo dice (`noCaseChosen`).
 *
 * El caso se lee congelado, como se eligió; si las entradas cambiaron desde
 * entonces, `caseMoved` trae la cifra de hoy al lado.
 */
export const NEGOTIATION_LEVERAGE_VERSION = "negotiation-leverage-1.0.0";

export const NEGOTIATION_PARAMETERS = {
  /** El piso del rango cuando el aviso pide en el p25 o debajo. */
  floorFractionOfAsking: 0.9,
} as const;

export type LeverageGap = "no_price" | "comparable_band_unavailable";

export type CurrentCase = {
  readonly dealCase: NegotiationCase;
  /** `null` cuando el caso hoy no se puede calcular. */
  readonly inputHash: string | null;
  readonly maxPurchaseUsd: number | null;
};

export type NegotiationLevers = {
  /** Días desde el primer avistaje de la casa: siempre «al menos». */
  readonly daysListed: number | null;
  readonly stale: Staleness | null;
  readonly priceCuts: number | null;
  /** Fracción positiva bajada desde el primer precio, o `null` sin bajas o sin precio. */
  readonly priceCutTotal: string | null;
  readonly relists: number | null;
  /** `(máx − mín) / mín` entre los avisos activos de la misma casa; `null` con uno solo. */
  readonly duplicateSpread: string | null;
  readonly activeListings: number | null;
  /** Lugar del precio en la banda, de 0 a 100; `null` sin banda. */
  readonly percentile: number | null;
};

export type WalkAway = {
  readonly usd: number;
  /** Qué cifra la fija: la mediana, lo que pide o el caso. */
  readonly binding: "p50" | "asking" | "case";
  readonly chosenCase: FrozenCase | null;
  readonly noCaseChosen: boolean;
  /** Cuánto queda el caso debajo del inicio del rango, o `null`. */
  readonly caseBelowRangeUsd: number | null;
  /** La cifra de hoy del caso cuando sus entradas cambiaron desde la elección. */
  readonly caseMoved: {
    readonly maxPurchaseUsd: number | null;
  } | null;
};

export type NegotiationLeverage =
  | {
      readonly status: "unavailable";
      readonly version: typeof NEGOTIATION_LEVERAGE_VERSION;
      readonly gaps: readonly LeverageGap[];
      readonly levers: NegotiationLevers;
    }
  | {
      readonly status: "computed";
      readonly version: typeof NEGOTIATION_LEVERAGE_VERSION;
      readonly askingUsd: number;
      readonly band: AvmBand;
      readonly range: {
        readonly lowUsd: number;
        readonly highUsd: number;
        readonly askingBelowP25: boolean;
      };
      readonly walkAway: WalkAway;
      readonly levers: NegotiationLevers;
    };

export function leversOf(input: {
  readonly history: UnitHistory | null;
  readonly staleness: Staleness | null;
  readonly percentile: number | null;
}): NegotiationLevers {
  const { history } = input;
  return {
    daysListed: history?.daysListed ?? null,
    stale: input.staleness,
    priceCuts: history?.priceCutCount ?? null,
    priceCutTotal: history?.priceCutTotal ?? null,
    relists: history?.relistCount ?? null,
    duplicateSpread: history?.duplicateSpread ?? null,
    activeListings: history?.activeListings ?? null,
    percentile: input.percentile,
  };
}

export function negotiationLeverage(input: {
  /** Lo que pide hoy la unidad, en dólares; `null` sin precio. */
  readonly askingUsd: number | null;
  /** La banda total de la unidad (p25/p50/p75 en dólares), o `null`. */
  readonly band: AvmBand | null;
  readonly percentile: number | null;
  readonly history: UnitHistory | null;
  readonly staleness: Staleness | null;
  readonly chosenCase: FrozenCase | null;
  /** El caso elegido calculado hoy, para avisar si se movió. */
  readonly currentCase: CurrentCase | null;
}): NegotiationLeverage {
  const levers = leversOf(input);
  const gaps: LeverageGap[] = [];
  if (input.askingUsd === null || !(input.askingUsd > 0)) gaps.push("no_price");
  if (input.band === null) gaps.push("comparable_band_unavailable");
  if (gaps.length > 0)
    return {
      status: "unavailable",
      version: NEGOTIATION_LEVERAGE_VERSION,
      gaps,
      levers,
    };

  const asking = Math.round(input.askingUsd!);
  const band = input.band!;
  const lowUsd = Math.round(
    Math.min(band.p25, asking * NEGOTIATION_PARAMETERS.floorFractionOfAsking),
  );
  const highUsd = Math.round(Math.min(band.p50, asking));

  const chosen = input.chosenCase;
  let usd = highUsd;
  let binding: WalkAway["binding"] = band.p50 < asking ? "p50" : "asking";
  if (chosen !== null && chosen.maxPurchaseUsd < usd) {
    usd = Math.round(chosen.maxPurchaseUsd);
    binding = "case";
  }
  const current = input.currentCase;
  const caseMoved =
    chosen !== null &&
    current !== null &&
    current.dealCase === chosen.dealCase &&
    current.inputHash !== chosen.inputHash
      ? { maxPurchaseUsd: current.maxPurchaseUsd }
      : null;

  return {
    status: "computed",
    version: NEGOTIATION_LEVERAGE_VERSION,
    askingUsd: asking,
    band,
    range: { lowUsd, highUsd, askingBelowP25: asking <= band.p25 },
    walkAway: {
      usd,
      binding,
      chosenCase: chosen,
      noCaseChosen: chosen === null,
      caseBelowRangeUsd:
        chosen !== null && chosen.maxPurchaseUsd < lowUsd
          ? Math.round(lowUsd - chosen.maxPurchaseUsd)
          : null,
      caseMoved,
    },
    levers,
  };
}
