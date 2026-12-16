import type { LegalFlag } from "./listing-capture";

/**
 * Lo que el título le hace al veredicto (`listing-title-1.0.0`, `F15-01`).
 * Boleto, posesión y sucesión mueven el valor de comparables
 * (`avm-comparable`) pero no el veredicto, que supone una escritura. La
 * tarjeta lo dice:
 *
 * - `boleto_only` y `possession` **marcan el veredicto**: sin escritura el
 *   negocio no se puede revender ni financiar igual, y lo que pasa pasa con
 *   esa condición.
 * - `succession` lleva **su marca**: se escritura cuando termina la
 *   sucesión, que es tiempo, no otro inmueble.
 *
 * Nunca cambia el veredicto ni un hash: es lo que se lee al lado.
 */
export const LISTING_TITLE_VERSION = "listing-title-1.0.0";

export type TitleRisk = "boleto_only" | "possession";

export type TitleMarks = {
  /** Lo que marca el veredicto; posesión antes que boleto. */
  readonly verdictMark: TitleRisk | null;
  readonly succession: boolean;
};

export const CLEAN_TITLE: TitleMarks = { verdictMark: null, succession: false };

export function titleMarks(flags: readonly LegalFlag[]): TitleMarks {
  return {
    verdictMark: flags.includes("possession")
      ? "possession"
      : flags.includes("boleto_only")
        ? "boleto_only"
        : null,
    succession: flags.includes("succession"),
  };
}
