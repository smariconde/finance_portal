import type { BestUse } from "./best-use";
import type { DealStress } from "./deal-stress";
import { DEFAULT_ALMOST_WITHIN } from "./real-estate-thesis";

/**
 * El veredicto de una unidad (`F13-21`): lo primero que se lee. **Pasa** si el
 * negocio cierra en el escenario estricto de `deal-stress`; **casi** si la
 * baja que pide entra en el umbral; **no** si pide más; **sin negocio** si
 * ninguno se calculó.
 */
export const VERDICTS = ["passes", "almost", "no", "none"] as const;
export type Verdict = (typeof VERDICTS)[number];

export function stressVerdict(
  stress: Extract<DealStress, { status: "computed" }>,
  almostWithin: number = DEFAULT_ALMOST_WITHIN,
): Exclude<Verdict, "none"> {
  if (stress.passes) return "passes";
  return stress.requiredDrop <= almostWithin ? "almost" : "no";
}

export function bestUseVerdict(
  use: BestUse | null,
  almostWithin?: number,
): Verdict {
  return use === null || use.best === null
    ? "none"
    : stressVerdict(use.best.stress, almostWithin);
}

/**
 * Las posiciones del medidor de precio, 0–100 desde cero dólares: hasta dónde
 * cierra y lo que pide. Un máximo negativo se dibuja en cero: no cierra a
 * ningún precio.
 */
export function priceGauge(
  priceUsd: number,
  maxUsd: number,
): { readonly price: number; readonly max: number } {
  const top = Math.max(priceUsd, maxUsd) * 1.06;
  if (!(top > 0)) return { price: 0, max: 0 };
  return {
    price: (priceUsd / top) * 100,
    max: (Math.max(0, maxUsd) / top) * 100,
  };
}
