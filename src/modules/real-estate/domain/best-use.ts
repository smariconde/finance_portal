import type { DealGap } from "./deal-cases";
import { BUSINESS_KINDS, type BusinessKind } from "./deal-kinds";
import type { DealCases, DealStress } from "./deal-stress";

/**
 * Lo que se puede hacer con lo que se compra (`best-use-2.0.0`, `F13-20`): el
 * negocio que más deja y, aparte, alquilarlo.
 *
 * - **Negocios**: remodelar y revender, desarrollar, ampliar (`F13-22`) y playa
 *   de cocheras (`F13-24`), los que el owner dejó prendidos. El mejor es el que
 *   más deja sobre el precio pedido en el escenario estricto de `deal-stress`
 *   (valor al p50, obra con su colchón): **margen** = `(máximo estricto −
 *   precio) / precio`, positivo pasa, negativo es la baja que pide. A todos se
 *   les pide el mismo retorno anual durante su plazo (`F13-27`), así se
 *   comparan. El segundo va al lado y los que no se calcularon dicen por qué.
 * - **Alquilar** no compite (`2.0.0`, owner 2026-12-08): se compra para tener y
 *   cobrar una renta, y se le pide lo que rinde un alquiler, no un negocio.
 *   Compitiendo, con 5 % de renta, 46 de los 50 primeros eran alquileres y
 *   tapaban lo demás. Se lee en su propia lista, por su renta.
 * - **Vivir** tampoco (owner, 2026-12-03): comparte las cuentas de remodelar
 *   pero no vende, así que siempre deja más. Es el caso de una tesis que lo
 *   pide y de la ficha.
 *
 * Empates por el orden de `BEST_USE_KINDS`. Ordena; no recomienda.
 */
export const BEST_USE_VERSION = "best-use-2.0.0";

export const BEST_USE_KINDS = BUSINESS_KINDS;
export type BestUseKind = BusinessKind;

type ComputedStress = Extract<DealStress, { status: "computed" }>;

/**
 * El estrés sin sus escenarios: lo que leen la lista, el mapa, el MCP y el
 * barrido. La corrida de evaluación (`F15-03`) guarda esto, porque los
 * escenarios sólo los muestra la ficha y son la mayor parte de los bytes.
 */
export type LeanStress = Omit<ComputedStress, "scenarios">;

export type BestUseOptionOf<S extends LeanStress> = {
  readonly kind: BestUseKind | "rent";
  /** `(máximo estricto − precio) / precio`. */
  readonly margin: number;
  readonly stress: S;
};

export type BestUseOption = BestUseOptionOf<ComputedStress>;
export type LeanBestUseOption = BestUseOptionOf<LeanStress>;

export type BestUseDiscardReason =
  DealGap | Extract<DealStress, { status: "unavailable" }>["reason"];

export type BestUseDiscard = {
  readonly kind: BestUseOption["kind"];
  readonly reason: BestUseDiscardReason;
};

export type BestUseOf<S extends LeanStress> = {
  readonly version: typeof BEST_USE_VERSION;
  /** El negocio de mayor margen, o `null` si ninguno se calculó. */
  readonly best: BestUseOptionOf<S> | null;
  readonly second: BestUseOptionOf<S> | null;
  /** Los negocios calculados, de mayor a menor margen. */
  readonly options: readonly BestUseOptionOf<S>[];
  readonly discarded: readonly BestUseDiscard[];
  /** Comprar para alquilar, o `null` si no se calculó. */
  readonly rent: BestUseOptionOf<S> | null;
};

export type BestUse = BestUseOf<ComputedStress>;
/** El mejor uso como lo guarda la corrida de evaluación: sin escenarios. */
export type LeanBestUse = BestUseOf<LeanStress>;

/** Un estrés sin sus seis escenarios: sólo los lee la ficha (`F15-03`). */
export function leanStress(stress: LeanStress): LeanStress {
  // El estrés vivo trae los escenarios aunque el tipo los esconda.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { scenarios: _scenarios, ...lean } = stress as LeanStress & {
    readonly scenarios?: unknown;
  };
  return lean;
}

function leanOption(option: LeanBestUseOption): LeanBestUseOption;
function leanOption(option: LeanBestUseOption | null): LeanBestUseOption | null;
function leanOption(
  option: LeanBestUseOption | null,
): LeanBestUseOption | null {
  if (option === null) return null;
  return {
    kind: option.kind,
    margin: option.margin,
    stress: leanStress(option.stress),
  };
}

/** El mejor uso sin los escenarios de cada negocio (`F15-03`). */
export function leanBestUse(use: LeanBestUse): LeanBestUse {
  return {
    version: use.version,
    best: leanOption(use.best),
    second: leanOption(use.second),
    options: use.options.map((option) => leanOption(option)),
    discarded: use.discarded,
    rent: leanOption(use.rent),
  };
}

function readOption(
  kind: BestUseOption["kind"],
  cases: DealCases,
  stresses: Readonly<Record<BestUseOption["kind"], DealStress>>,
): BestUseOption | BestUseDiscard {
  const result = cases[kind];
  const stress = stresses[kind];
  if (result.status === "unavailable")
    return { kind, reason: result.gaps[0] ?? "case_unavailable" };
  if (stress.status === "unavailable") return { kind, reason: stress.reason };
  if (!(stress.priceUsd > 0)) return { kind, reason: "no_price" };
  return {
    kind,
    margin: (stress.strict.maxPurchaseUsd - stress.priceUsd) / stress.priceUsd,
    stress,
  };
}

export function bestUse(
  cases: DealCases,
  stresses: Readonly<Record<BestUseOption["kind"], DealStress>>,
  /** Los negocios que compiten. */
  businesses: readonly BestUseKind[] = BEST_USE_KINDS,
): BestUse {
  const options: BestUseOption[] = [];
  const discarded: BestUseDiscard[] = [];
  for (const kind of BEST_USE_KINDS) {
    if (!businesses.includes(kind)) continue;
    const option = readOption(kind, cases, stresses);
    if ("stress" in option) options.push(option);
    else discarded.push(option);
  }
  // Estable: a igual margen queda el orden de `BEST_USE_KINDS`.
  options.sort((a, b) => b.margin - a.margin);
  const rent = readOption("rent", cases, stresses);
  return {
    version: BEST_USE_VERSION,
    best: options[0] ?? null,
    second: options[1] ?? null,
    options,
    discarded,
    rent: "stress" in rent ? rent : null,
  };
}

/**
 * El mejor uso como se guarda (`F15-03`): sin `best` ni `second`, que son
 * siempre las dos primeras opciones (ordenadas por margen, estable). Guardarlas
 * repetía medio kilobyte por casa.
 */
export type PackedBestUse = Omit<LeanBestUse, "best" | "second">;

export function packBestUse(use: LeanBestUse): PackedBestUse {
  return {
    version: use.version,
    options: use.options,
    discarded: use.discarded,
    rent: use.rent,
  };
}

export function unpackBestUse(use: PackedBestUse): LeanBestUse {
  return {
    version: use.version,
    best: use.options[0] ?? null,
    second: use.options[1] ?? null,
    options: use.options,
    discarded: use.discarded,
    rent: use.rent,
  };
}
