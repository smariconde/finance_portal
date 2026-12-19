import type { AvmBand } from "./avm-comparable";
import { scopeOf, type DealContext } from "./deal-cases";
import type { DealKind } from "./deal-kinds";
import {
  atQuantile,
  maxPurchaseOf,
  type DealCases,
  type MaxPurchaseLevers,
} from "./deal-stress";
import {
  BUILDS_NEW,
  STRICT_VALUE,
  strictWorksFactorOf,
  type DealParameterKey,
} from "./deal-settings";

/**
 * Qué tiene que salir bien (`deal-breakeven-1.0.0`, `F15-02`). Para cada
 * negocio que vende o renta —flip, desarrollo, ampliar, cochera, alquilar—, el
 * valor de cada variable en que el caso deja de cerrar (o empieza a cerrar)
 * con las demás quietas en el escenario estricto de `deal-stress`: el precio
 * pedido contra el mismo precio máximo, redondeado igual. El veredicto no
 * cambia: sigue siendo el estricto.
 *
 * - **Percentil de venta**: una altura continua de la banda, leída del reparto
 *   de los residuos fuera de muestra de su segmento (`residualCurve`): el p50
 *   de la banda corrido por `R(q) − R(50)`. En flip, el de la casa; en
 *   desarrollo y ampliar, el del departamento a estrenar.
 * - **Sobrecosto de obra**: lo que la obra sale de más sobre su costo.
 * - **Meses**: el plazo del negocio, en el que crece lo invertido.
 * - **Alquiler** y **ocupación**: el alquiler mensual al p50 (por plaza en
 *   cochera) y la fracción del año alquilada; los dos mueven el neto.
 *
 * Se busca por bisección acotada dentro de un rango declarado; si el caso
 * cierra aun en el peor extremo es `always_closes`, si no cierra ni en el
 * mejor es `never_closes`: nunca un número fuera del rango. La holgura es
 * cuánto se mueve la variable, sobre su valor del estricto, hasta que cambia
 * el veredicto. Se calcula al leer y no entra en ningún hash.
 *
 * `1.1.0` (`F15-13`): el sobrecosto de desarrollar y ampliar es el de obra
 * nueva (`newWorksOverrun`), el mismo que usa el estricto de
 * `deal-stress-4.0.0`.
 */
export const DEAL_BREAKEVEN_VERSION = "deal-breakeven-1.1.0";

export const BREAKEVEN_VARIABLES = [
  "sale_percentile",
  "works_overrun",
  "months",
  "rent",
  "occupancy",
] as const;
export type BreakevenVariable = (typeof BREAKEVEN_VARIABLES)[number];

export const BREAKEVEN_KINDS = [
  "flip",
  "develop",
  "expand",
  "parking",
  "rent",
] as const satisfies readonly DealKind[];
export type BreakevenKind = (typeof BREAKEVEN_KINDS)[number];

/** Los rangos declarados de la búsqueda. */
export const BREAKEVEN_PARAMETERS = {
  /** Percentiles del reparto de residuos. */
  salePercentile: [1, 99],
  /** Sobrecosto de la obra, fracción. */
  worksOverrun: [0, 1],
  /** Meses del negocio: el rango de los parámetros del owner. */
  months: [1, 60],
  /** El alquiler, como múltiplo del p50. */
  rentMultiple: [0.25, 3],
  /** Fracción del año alquilada. */
  occupancy: [0.1, 1],
  /** Pasos de la bisección: el ancho del rango entre 2^48. */
  steps: 48,
} as const;

export type BreakevenStatus = "breaks_at" | "always_closes" | "never_closes";

export type Breakeven = {
  readonly variable: BreakevenVariable;
  /** Si subirla ayuda al caso o lo complica. */
  readonly direction: "higher_helps" | "lower_helps";
  /** Su valor en el escenario estricto. */
  readonly strictValue: number;
  readonly range: readonly [number, number];
  readonly status: BreakevenStatus;
  /**
   * El parámetro del owner que la mueve —el que `simulate` y Configuración
   * cambian—, o `null` cuando sale del mercado: la banda o los avisos.
   */
  readonly parameter: DealParameterKey | null;
  /** El valor en que cambia el veredicto; `null` fuera del rango. */
  readonly breakeven: number | null;
  /**
   * Cuánto se mueve, sobre el valor del estricto, hasta que cambia el
   * veredicto: positiva y en contra del caso cuando cierra, la mejora que
   * necesita cuando no. `null` fuera del rango.
   */
  readonly slack: number | null;
};

export type DealBreakeven =
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_BREAKEVEN_VERSION;
      readonly kind: BreakevenKind;
      /** Si cierra en el estricto: el mismo veredicto de `deal-stress`. */
      readonly closes: boolean;
      /** Ordenadas por la que menos holgura tiene. */
      readonly variables: readonly Breakeven[];
    }
  | { readonly status: "unavailable"; readonly reason: "case_unavailable" };

/**
 * Una altura continua de una banda: su p50 corrido por la distancia, en log,
 * entre los residuos del percentil y los del 50. En los percentiles 25, 50 y
 * 75 vuelve, salvo redondeo, la banda misma.
 */
export function bandAtPercentile(
  band: AvmBand,
  curve: readonly number[],
  percentile: number,
): number {
  const position = Math.min(100, Math.max(0, percentile));
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const residual = curve[low] + (curve[high] - curve[low]) * (position - low);
  return band.p50 * Math.exp(residual - curve[50]);
}

type MonthsKey =
  | "monthsFinishes"
  | "monthsSystems"
  | "monthsFull"
  | "developMonths"
  | "expandMonths";

/** El parámetro de meses que lee un caso: en flip, el de su alcance de obra. */
function monthsKey(
  kind: BreakevenKind,
  context: DealContext,
): MonthsKey | null {
  if (kind === "develop") return "developMonths";
  if (kind === "expand") return "expandMonths";
  if (kind !== "flip") return null;
  return (
    {
      finishes: "monthsFinishes",
      systems: "monthsSystems",
      full: "monthsFull",
    } as const
  )[scopeOf(context).scope];
}

type Probe = {
  readonly variable: BreakevenVariable;
  readonly parameter: DealParameterKey | null;
  readonly direction: "higher_helps" | "lower_helps";
  readonly strictValue: number;
  readonly range: readonly [number, number];
  /** Si el caso cierra con la variable en `x` y lo demás en el estricto. */
  readonly closes: (x: number) => boolean;
  /** Redondeo del valor publicado. */
  readonly digits: number;
  /** Sobre qué se mide la holgura; por defecto, el valor del estricto. */
  readonly magnitude?: number;
};

export function dealBreakeven(input: {
  readonly kind: BreakevenKind;
  readonly context: DealContext;
  readonly cases: DealCases;
  /**
   * El reparto de residuos de la banda que vende el caso: el de la casa en
   * flip, el de los departamentos en desarrollo y ampliar. Sin él no hay
   * percentil de venta.
   */
  readonly saleCurve: readonly number[] | null;
}): DealBreakeven {
  const { kind, context, cases } = input;
  const price = context.priceUsd;
  const maxPurchase = maxPurchaseOf(kind, context, cases);
  if (maxPurchase === null || price === null)
    return { status: "unavailable", reason: "case_unavailable" };

  const p = context.parameters;
  const strict: MaxPurchaseLevers = {
    value: atQuantile(STRICT_VALUE),
    worksFactor: strictWorksFactorOf(kind, p),
    rentScale: 1,
  };
  const closesWith = (
    levers: Partial<MaxPurchaseLevers>,
    withContext: DealContext = context,
  ): boolean => {
    const max =
      withContext === context
        ? maxPurchase
        : maxPurchaseOf(kind, withContext, cases)!;
    return price <= Math.round(max({ ...strict, ...levers }));
  };

  const probes: Probe[] = [];
  const sells = kind === "flip" || kind === "develop" || kind === "expand";
  if (sells && input.saleCurve !== null) {
    const curve = input.saleCurve;
    probes.push({
      variable: "sale_percentile",
      parameter: null,
      direction: "higher_helps",
      strictValue: 50,
      range: BREAKEVEN_PARAMETERS.salePercentile,
      closes: (x) =>
        closesWith({ value: (band) => bandAtPercentile(band, curve, x) }),
      digits: 1,
    });
  }
  if (hasWorks(kind, cases)) {
    const overrun = BUILDS_NEW.has(kind) ? "newWorksOverrun" : "worksOverrun";
    probes.push({
      variable: "works_overrun",
      parameter: overrun,
      direction: "lower_helps",
      strictValue: p[overrun],
      range: BREAKEVEN_PARAMETERS.worksOverrun,
      closes: (x) => closesWith({ worksFactor: 1 + x }),
      digits: 3,
      // Sobre lo que sale la obra entera: un colchón de cero no la indefine.
      magnitude: 1 + p[overrun],
    });
  }
  const months = monthsKey(kind, context);
  if (months !== null)
    probes.push({
      variable: "months",
      parameter: months,
      direction: "lower_helps",
      strictValue: p[months],
      range: BREAKEVEN_PARAMETERS.months,
      closes: (x) =>
        closesWith({}, { ...context, parameters: { ...p, [months]: x } }),
      digits: 1,
    });
  const rent = rentOf(kind, cases, p.parkingOccupancy);
  if (rent !== null) {
    const [low, high] = BREAKEVEN_PARAMETERS.rentMultiple;
    probes.push({
      variable: "rent",
      parameter: rent.parameter,
      direction: "higher_helps",
      strictValue: rent.monthlyUsd,
      range: [rent.monthlyUsd * low, rent.monthlyUsd * high],
      closes: (x) => closesWith({ rentScale: x / rent.monthlyUsd }),
      digits: 0,
    });
    probes.push({
      variable: "occupancy",
      parameter: kind === "parking" ? "parkingOccupancy" : "rentOccupancy",
      direction: "higher_helps",
      strictValue: rent.occupancy,
      range: BREAKEVEN_PARAMETERS.occupancy,
      closes: (x) => closesWith({ rentScale: x / rent.occupancy }),
      digits: 3,
    });
  }

  const closes = closesWith({});
  const variables = probes.map((probe) => solve(probe));
  return {
    status: "computed",
    version: DEAL_BREAKEVEN_VERSION,
    kind,
    closes,
    variables: [...variables].sort(byDecisiveness),
  };
}

function hasWorks(kind: BreakevenKind, cases: DealCases): boolean {
  switch (kind) {
    case "rent":
      return cases.rent.status === "computed" && cases.rent.worksUsd > 0;
    case "parking":
      return cases.parking.status === "computed" && cases.parking.capexUsd > 0;
    default:
      return true;
  }
}

function rentOf(
  kind: BreakevenKind,
  cases: DealCases,
  parkingOccupancy: number,
): {
  readonly monthlyUsd: number;
  readonly occupancy: number;
  /** Sólo el alquiler declarado de una plaza es un parámetro. */
  readonly parameter: DealParameterKey | null;
} | null {
  if (kind === "rent" && cases.rent.status === "computed")
    return {
      monthlyUsd: cases.rent.market.monthlyUsd.p50,
      occupancy: cases.rent.occupancy,
      parameter: null,
    };
  if (kind === "parking" && cases.parking.status === "computed") {
    return {
      monthlyUsd: cases.parking.rent.usdPerMonth.p50,
      occupancy: parkingOccupancy,
      parameter:
        cases.parking.rent.basis === "declared" ? "parkingRentArs" : null,
    };
  }
  return null;
}

/**
 * El borde entre cerrar y no cerrar dentro del rango. El peor extremo es el
 * de la dirección que complica al caso; si ahí cierra, siempre cierra.
 */
function solve(probe: Probe): Breakeven {
  const [low, high] = probe.range;
  const worst = probe.direction === "higher_helps" ? low : high;
  const best = probe.direction === "higher_helps" ? high : low;
  const base = {
    variable: probe.variable,
    parameter: probe.parameter,
    direction: probe.direction,
    strictValue: probe.strictValue,
    range: probe.range,
  } as const;
  if (probe.closes(worst))
    return { ...base, status: "always_closes", breakeven: null, slack: null };
  if (!probe.closes(best))
    return { ...base, status: "never_closes", breakeven: null, slack: null };

  // `closing` cierra y `failing` no: se achican hasta que se tocan.
  let closing = best;
  let failing = worst;
  for (let step = 0; step < BREAKEVEN_PARAMETERS.steps; step += 1) {
    const middle = (closing + failing) / 2;
    if (probe.closes(middle)) closing = middle;
    else failing = middle;
  }
  const breakeven = roundTo(closing, probe.digits);
  return {
    ...base,
    status: "breaks_at",
    breakeven,
    slack:
      Math.abs(closing - probe.strictValue) /
      (probe.magnitude ?? probe.strictValue),
  };
}

const roundTo = (value: number, digits: number) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

/** La que decide primero: la de menos holgura; las de fuera del rango al final. */
function byDecisiveness(a: Breakeven, b: Breakeven): number {
  const rank = (x: Breakeven) => x.slack ?? Number.POSITIVE_INFINITY;
  if (rank(a) !== rank(b)) return rank(a) < rank(b) ? -1 : 1;
  return (
    BREAKEVEN_VARIABLES.indexOf(a.variable) -
    BREAKEVEN_VARIABLES.indexOf(b.variable)
  );
}
