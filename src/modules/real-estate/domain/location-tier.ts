/**
 * Qué tan buena es la ubicación de una casa contra las demás
 * (`location-tier-1.0.0`, `F15-01`): el tercil del valor de la tierra de su
 * punto (`land-value-index-1.0.0`) entre **todos los puntos guardados**. La
 * valuación de IDECOR ya mira lo que el owner llama buena ubicación —Nueva
 * Córdoba, el Centro, el Cerro arriba; la periferia abajo— sin pesos que
 * alguien tenga que inventar.
 *
 * Es un orden, no un precio: los cortes se recalculan con cada lectura y
 * nunca se pasan a dólares. Sin punto o sin valor, `null`: la casa no se
 * ubica, nunca cae en el tercil de abajo por defecto. Con menos de
 * `minPoints` puntos no hay terciles.
 */
export const LOCATION_TIER_VERSION = "location-tier-1.0.0";

export const LOCATION_TIERS = ["low", "mid", "high"] as const;
export type LocationTier = (typeof LOCATION_TIERS)[number];

export const LOCATION_TIER_PARAMETERS = { minPoints: 30 } as const;

export type LocationTierCuts =
  | {
      readonly status: "measured";
      /** $/m² de VUT: debajo es `low`; desde `high` es `high`. */
      readonly mid: number;
      readonly high: number;
      readonly n: number;
    }
  | { readonly status: "insufficient"; readonly n: number };

function quantile(sorted: readonly number[], at: number): number {
  const position = (sorted.length - 1) * at;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

export function locationTierCuts(values: Iterable<number>): LocationTierCuts {
  const sorted = [...values]
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b);
  if (sorted.length < LOCATION_TIER_PARAMETERS.minPoints)
    return { status: "insufficient", n: sorted.length };
  return {
    status: "measured",
    mid: quantile(sorted, 1 / 3),
    high: quantile(sorted, 2 / 3),
    n: sorted.length,
  };
}

export function locationTierOf(
  landValue: number | null,
  cuts: LocationTierCuts,
): LocationTier | null {
  if (cuts.status !== "measured" || landValue === null || !(landValue > 0))
    return null;
  if (landValue >= cuts.high) return "high";
  if (landValue >= cuts.mid) return "mid";
  return "low";
}

/** Para ordenar: de la mejor ubicación a la peor; sin ubicar, `null`. */
export function locationTierRank(tier: LocationTier | null): number | null {
  return tier === null ? null : LOCATION_TIERS.indexOf(tier);
}
