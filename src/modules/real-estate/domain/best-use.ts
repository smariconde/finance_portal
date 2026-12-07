import type { DealGap, DevelopCase, FlipCase } from "./deal-cases";
import type { ExpandCase } from "./deal-expand";
import type { ParkingCase } from "./deal-parking";
import type { DealStress } from "./deal-stress";

/**
 * El mejor uso de lo que se compra (`best-use-1.2.0`, `F13-20`, pedido del
 * owner del 2026-12-02): entre los negocios que aplican a la unidad según
 * `purchased-object-1.0.0`, el que más deja sobre el precio pedido en el
 * escenario estricto de `deal-stress-2.1.0` (terminada o departamento nuevo
 * al p50, obra +25 %).
 *
 * - **Margen** = `(máximo estricto − precio) / precio`: positivo pasa,
 *   negativo es la baja que pide. Es la misma cifra que ordena una tesis.
 *   Desde `deal-stress-2.0.0` (`F13-27`) los dos negocios exigen el mismo
 *   retorno anual durante su propio plazo, así el margen de uno se compara
 *   con el del otro.
 * - **Negocios**: flip, desarrollo y, desde `1.1.0` (`F13-22`), ampliar, y
 *   desde `1.2.0` (`F13-24`) cochera. Vivir **no** compite (owner, 2026-12-03,
 *   con la tabla): comparte el valor terminado y la obra con flip pero se
 *   compara contra comprarla terminada, sin vender, así que siempre deja más
 *   —medido sobre 911 unidades con los dos casos, flip le ganó a vivir en
 *   0—. Vivir sigue siendo el caso de una tesis que lo pide y de la ficha.
 *   Renta entra acá cuando exista; subdividir se midió y no se construyó
 *   (`F13-25`, ADR 0089).
 * - El segundo va al lado; cada negocio que no se calculó dice por qué con
 *   un solo código (el primer hueco del caso o el motivo del estrés).
 *
 * Empates por el orden de `BEST_USE_KINDS`. Ordena; no recomienda.
 */
export const BEST_USE_VERSION = "best-use-1.2.0";

export const BEST_USE_KINDS = ["flip", "develop", "expand", "parking"] as const;
export type BestUseKind = (typeof BEST_USE_KINDS)[number];

type ComputedStress = Extract<DealStress, { status: "computed" }>;

export type BestUseOption = {
  readonly kind: BestUseKind;
  /** `(máximo estricto − precio) / precio`. */
  readonly margin: number;
  readonly stress: ComputedStress;
};

export type BestUseDiscardReason =
  DealGap | Extract<DealStress, { status: "unavailable" }>["reason"];

export type BestUseDiscard = {
  readonly kind: BestUseKind;
  readonly reason: BestUseDiscardReason;
};

export type BestUse = {
  readonly version: typeof BEST_USE_VERSION;
  /** El de mayor margen, o `null` si ningún negocio se calculó. */
  readonly best: BestUseOption | null;
  readonly second: BestUseOption | null;
  /** Los calculados, de mayor a menor margen. */
  readonly options: readonly BestUseOption[];
  readonly discarded: readonly BestUseDiscard[];
};

export type BestUseCases = {
  readonly flip: { readonly result: FlipCase; readonly stress: DealStress };
  readonly develop: {
    readonly result: DevelopCase;
    readonly stress: DealStress;
  };
  readonly expand: { readonly result: ExpandCase; readonly stress: DealStress };
  readonly parking: {
    readonly result: ParkingCase;
    readonly stress: DealStress;
  };
};

export function bestUse(cases: BestUseCases): BestUse {
  const options: BestUseOption[] = [];
  const discarded: BestUseDiscard[] = [];
  for (const kind of BEST_USE_KINDS) {
    const { result, stress } = cases[kind];
    if (result.status === "unavailable") {
      discarded.push({ kind, reason: result.gaps[0] ?? "case_unavailable" });
      continue;
    }
    if (stress.status === "unavailable") {
      discarded.push({ kind, reason: stress.reason });
      continue;
    }
    if (!(stress.priceUsd > 0)) {
      discarded.push({ kind, reason: "no_price" });
      continue;
    }
    options.push({
      kind,
      margin:
        (stress.strict.maxPurchaseUsd - stress.priceUsd) / stress.priceUsd,
      stress,
    });
  }
  // Estable: a igual margen queda el orden de `BEST_USE_KINDS`.
  options.sort((a, b) => b.margin - a.margin);
  return {
    version: BEST_USE_VERSION,
    best: options[0] ?? null,
    second: options[1] ?? null,
    options,
    discarded,
  };
}
