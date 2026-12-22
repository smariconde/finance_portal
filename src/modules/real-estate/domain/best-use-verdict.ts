import type { VerdictStress } from "./best-use";
import { needsReview, type ListingQuality } from "./listing-quality";

/**
 * El veredicto de una unidad (`F13-21`): lo primero que se lee. **Pasa** si el
 * negocio cierra en el escenario estricto de `deal-stress`; **casi** si la
 * baja que pide entra en el umbral; **no** si pide más; **sin negocio** si
 * ninguno se calculó.
 */
export const VERDICTS = ["passes", "almost", "no", "none"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** Lo que el veredicto lee de un mejor uso: su mejor negocio. */
type VerdictBestUse = {
  readonly best: { readonly stress: VerdictStress } | null;
} | null;

export function stressVerdict(
  stress: VerdictStress,
  /** La baja que acepta una tesis; sin ella, la del owner. */
  almostWithin: number = stress.almostWithin,
): Exclude<Verdict, "none"> {
  if (stress.passes) return "passes";
  return stress.requiredDrop <= almostWithin ? "almost" : "no";
}

export function bestUseVerdict(
  use: VerdictBestUse,
  almostWithin?: number,
): Verdict {
  return use === null || use.best === null
    ? "none"
    : stressVerdict(use.best.stress, almostWithin);
}

/**
 * El veredicto de un aviso en la lista (`F15-01`): **revisar** antes que
 * cualquier otro cuando el aviso tiene un motivo de `listing-quality-1.0.0`.
 * «Revisar» nunca cuenta como «pasa» ni «casi».
 */
export const LISTING_VERDICTS = [...VERDICTS, "review"] as const;
export type ListingVerdict = (typeof LISTING_VERDICTS)[number];

export function listingVerdict(
  use: VerdictBestUse,
  quality: Pick<ListingQuality, "reasons">,
  almostWithin?: number,
): ListingVerdict {
  return needsReview(quality) ? "review" : bestUseVerdict(use, almostWithin);
}

/** Pasa o casi: lo que la lista, «Hoy» y el barrido ponen primero. */
export function isCandidate(verdict: ListingVerdict): boolean {
  return verdict === "passes" || verdict === "almost";
}

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * El margen en palabras (`F15-18`): cuánto más de lo que pide se puede pagar, o
 * cuánto tiene que bajar. No dice «margen», que se lee como ganancia, ni
 * «holgura», que nombra los quiebres. Desde −100 % el máximo es cero o menos y
 * ninguna baja lo cierra.
 */
export function marginHeadline(margin: number): string {
  if (margin <= -1) return "No cierra";
  const points = Math.round(Math.abs(margin) * 100);
  if (margin >= 0)
    return points === 0 ? "Cierra justo" : `Hasta +${integer.format(points)} %`;
  return `Bajar ${points === 0 ? "<1" : integer.format(points)} %`;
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
