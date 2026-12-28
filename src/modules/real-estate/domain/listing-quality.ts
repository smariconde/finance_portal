import type { AvmUnit } from "./avm-comparable";
import type { SurfaceState } from "./listing-confidence";
import {
  landValuePlausibility,
  lotAreaOf,
  type LandValuePlausibility,
  type MarketLandRatio,
} from "./land-value-plausibility";

/**
 * Si un aviso se puede creer lo suficiente para competir por el primer lugar
 * (`listing-quality-1.0.0`, `F15-01`). Ordenar por margen con un modelo de
 * 20–40 % de error pone arriba los avisos donde más se equivoca: tipo,
 * superficie o precio mal cargados. Medido el 2026-12-11 por el MCP sobre
 * Production: de los 60 primeros «pasa», 10 pedían menos de la mitad del p25
 * y 43 tenían percentil ≤ 5.
 *
 * Un aviso con algún motivo está en **«Revisar»**, antes del ranking: no
 * cuenta como «pasa» ni «casi» en la lista, «Hoy», las tesis, el barrido
 * dirigido ni el MCP. Cada motivo es un hecho, nunca una probabilidad:
 *
 * - `far_below_band`: pide menos de la mitad del p25 de su banda
 *   (`opportunity-ranking`, `farBelowBand`).
 * - `bottom_percentile_unseen`: percentil ≤ 5 sin la ficha leída. La tarjeta
 *   no trae descripción ni cocheras; la ficha es lo que lo confirma, y es lo
 *   único que el barrido puede ir a buscar.
 * - `surfaces_incoherent`: las superficies se contradicen
 *   (`listing-confidence-1.0.0`).
 * - `area_missing` (`1.1.0`, `F15-22`): no hay superficie que valuar. Antes
 *   se leía como una contradicción, y ocho de cada diez «Revisar» eran avisos
 *   de La Voz cuya ficha nadie había abierto. Con la ficha sin leer se cuentan
 *   aparte (`pending-details-1.0.0`).
 * - `below_land_value`: en una parcela entera, pide menos de un tercio de lo
 *   que el mercado paga por su tierra (`land-value-plausibility-1.0.0`). No
 *   depende del modelo de comparables.
 */
export const LISTING_QUALITY_VERSION = "listing-quality-1.1.0";

export const QUALITY_REASONS = [
  "far_below_band",
  "bottom_percentile_unseen",
  "surfaces_incoherent",
  "area_missing",
  "below_land_value",
] as const;
export type QualityReason = (typeof QUALITY_REASONS)[number];

export const LISTING_QUALITY_PARAMETERS = {
  /** Percentil hasta el cual, sin ficha, el aviso se revisa. */
  bottomPercentile: 5,
} as const;

export type ListingQuality = {
  readonly version: typeof LISTING_QUALITY_VERSION;
  /** Vacío: se puede creer. En el orden de `QUALITY_REASONS`. */
  readonly reasons: readonly QualityReason[];
};

export const TRUSTED: ListingQuality = {
  version: LISTING_QUALITY_VERSION,
  reasons: [],
};

export function listingQuality(input: {
  readonly farBelowBand: boolean;
  /** El percentil en su banda, o `null` sin banda. */
  readonly percentile: number | null;
  readonly detailSeen: boolean;
  readonly surfaces: SurfaceState;
  readonly belowLandValue: boolean;
}): ListingQuality {
  const results: Record<QualityReason, boolean> = {
    far_below_band: input.farBelowBand,
    bottom_percentile_unseen:
      input.percentile !== null &&
      input.percentile <= LISTING_QUALITY_PARAMETERS.bottomPercentile &&
      !input.detailSeen,
    surfaces_incoherent: input.surfaces === "contradictory",
    area_missing: input.surfaces === "missing",
    below_land_value: input.belowLandValue,
  };
  return {
    version: LISTING_QUALITY_VERSION,
    reasons: QUALITY_REASONS.filter((reason) => results[reason]),
  };
}

export function needsReview(quality: Pick<ListingQuality, "reasons">): boolean {
  return quality.reasons.length > 0;
}

/**
 * Lo único que el barrido puede resolver: un percentil bajo sin ficha. Un
 * precio lejos de la banda o una tierra que no cierra no se arreglan leyendo
 * la ficha.
 */
export function resolvableBySweep(
  quality: Pick<ListingQuality, "reasons">,
): boolean {
  return (
    quality.reasons.length > 0 &&
    quality.reasons.every((reason) => reason === "bottom_percentile_unseen")
  );
}

/**
 * La calidad de un aviso con su control de tierra, desde lo que ya se leyó:
 * lo comparten la lista, la ficha, «Hoy» y las tesis, así ninguna superficie
 * decide distinto.
 */
export function assessListing(input: {
  readonly farBelowBand: boolean;
  readonly percentile: number | null;
  readonly detailSeen: boolean;
  readonly surfaces: SurfaceState;
  readonly wholeParcel: boolean;
  /** El valor de comparables de la unidad, o `null` sin él. */
  readonly unit: Pick<
    AvmUnit,
    "propertyType" | "priceUsd" | "areaM2" | "landAreaM2" | "landValue"
  > | null;
  readonly landRatio: MarketLandRatio;
}): {
  readonly quality: ListingQuality;
  readonly landPlausibility: LandValuePlausibility;
} {
  const { unit } = input;
  const landPlausibility = landValuePlausibility({
    wholeParcel: input.wholeParcel,
    priceUsd: unit === null ? null : Math.round(unit.priceUsd),
    lotAreaM2: unit === null ? null : lotAreaOf(unit),
    landValue: unit?.landValue ?? null,
    market: input.landRatio,
  });
  return {
    quality: listingQuality({
      farBelowBand: input.farBelowBand,
      percentile: input.percentile,
      detailSeen: input.detailSeen,
      surfaces: input.surfaces,
      belowLandValue:
        landPlausibility.status === "measured" && landPlausibility.belowLand,
    }),
    landPlausibility,
  };
}
