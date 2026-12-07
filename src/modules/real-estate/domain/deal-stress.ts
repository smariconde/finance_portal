import {
  buyFactor,
  developResidual,
  remodelCost,
  scopeOf,
  sellFactor,
  type DealContext,
  type DevelopCase,
  type FlipCase,
  type LiveInCase,
} from "./deal-cases";
import {
  BUSINESS_TERMS,
  DEFAULT_CLOSING_DISCOUNT,
  FLIP,
  requiredGrowth,
  STRICT_SCENARIO,
} from "./deal-parameters";
import { expandMaxPurchase, expandParts, type ExpandCase } from "./deal-expand";
import { parkingMaxPurchase, type ParkingCase } from "./deal-parking";
import type { DealKind } from "./deals-summary";

/**
 * Si un caso aguanta un mercado peor (`deal-stress-1.0.0`, `F13-17`, owner
 * 2026-12-01). Los casos de `F13-08` venden la casa terminada al p75 de su
 * banda y presupuestan la obra al ICC; una tesis no se puede apoyar en eso
 * solo. Seis escenarios: el valor terminado (o el departamento nuevo, en
 * desarrollo) al p25, p50 o p75, por la obra al costo o un 25 % más cara.
 *
 * - **Escenario estricto**: p50 y obra +25 %. Un caso **pasa** sólo si cierra
 *   ahí, es decir si el precio pedido no supera el precio máximo de compra de
 *   ese escenario. El owner pidió p25 (2026-12-01); medido el 2026-12-02 sobre
 *   los 1.111 avisos de Production, con la terminada al p25 de su propia banda
 *   la baja mediana necesaria era 112 % (la terminada valía menos que la casa
 *   sin obra: el caso de `F13-08` la vende al p75) y pasaban 4 casas de 514
 *   en toda la ciudad; con p50 y obra +25 % pasan 16 y casi 5. El owner eligió
 *   p50 con la tabla.
 * - Si no pasa, se dice en cuántos de los seis cierra y cuánto tiene que
 *   bajar el precio hasta el máximo del estricto.
 *
 * El precio máximo de compra: vivir, el que iguala comprarla terminada.
 * Los negocios tienen una base común (`2.0.0`, `F13-27`, owner 2026-12-07,
 * `business-terms-cordoba-1.0.0`): el precio que deja a lo invertido crecer al
 * retorno anual exigido durante el plazo del negocio, con la compra y la obra
 * al principio y la venta al final —flip en `FLIP.months`, desarrollo en
 * `developMonths`—. `1.0.0` pedía al flip ganancia cero y al desarrollo el
 * residual del lote con el 20 % del desarrollador, sin plazo: un «pasa» no
 * quería decir lo mismo en los dos (de 26 que pasaban, 19 eran desarrollos;
 * con la base común pasan 7). Los casos de la ficha y lo congelado en una
 * negociación no cambian: esto se calcula al leer y **no** entra en el
 * contexto del caso, así ningún hash se mueve. `2.1.0` (`F13-22`)
 * suma ampliar: el precio de las unidades nuevas se mueve entre p25 y p75 y la
 * casa se vende siempre como está; `2.2.0` (`F13-23`) desarrolla los m² del
 * caso, con el tope de unidades de la zona; `2.3.0` (`F13-24`) suma cochera,
 * donde lo que se mueve entre p25 y p75 es el alquiler por plaza. Dólares enteros; estimación en
 * `number`, como los casos.
 */
export { STRICT_SCENARIO };

export const DEAL_STRESS_VERSION = "deal-stress-2.3.0";

export const STRESS_VALUE_QUANTILES = ["p25", "p50", "p75"] as const;
export type StressQuantile = (typeof STRESS_VALUE_QUANTILES)[number];

/** La obra al costo o un 25 % más cara. */
export const STRESS_WORKS_FACTORS = [1, 1.25] as const;

export type StressScenario = {
  readonly value: StressQuantile;
  readonly worksFactor: number;
  readonly maxPurchaseUsd: number;
  readonly closes: boolean;
};

export type DealStress =
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_STRESS_VERSION;
      readonly kind: DealKind;
      readonly priceUsd: number;
      readonly scenarios: readonly StressScenario[];
      /** Cuántos de los seis cierran. */
      readonly closing: number;
      readonly strict: StressScenario;
      /** Si cierra en el estricto. */
      readonly passes: boolean;
      /** Cuánto tiene que bajar el precio para cerrar en el estricto; 0 si pasa. */
      readonly requiredDropUsd: number;
      /** La misma baja sobre el precio pedido, como fracción. */
      readonly requiredDrop: number;
    }
  | {
      readonly status: "unavailable";
      readonly reason: "case_unavailable" | "value_quantiles_missing";
    };

/** Las tres alturas del valor terminado, total de la casa. */
export type FinishedQuantiles = {
  readonly p25: number;
  readonly p50: number;
  readonly p75: number;
};

export function dealStress(input: {
  readonly kind: DealKind;
  readonly context: DealContext;
  readonly result:
    LiveInCase | FlipCase | DevelopCase | ExpandCase | ParkingCase;
  /** La banda total de la propia casa; desarrollo usa la del departamento nuevo. */
  readonly finished: FinishedQuantiles | null;
}): DealStress {
  const { kind, context, result } = input;
  if (result.status !== "computed" || context.priceUsd === null)
    return { status: "unavailable", reason: "case_unavailable" };

  let maxPurchase: (value: StressQuantile, works: number) => number;
  if (kind === "develop") {
    const band = context.newApartmentPerM2!;
    const buildable = (result as Extract<DevelopCase, { status: "computed" }>)
      .buildableM2;
    const growth = requiredGrowth(BUSINESS_TERMS.developMonths);
    maxPurchase = (value, works) => {
      const { sales, construction } = developResidual(
        context,
        buildable,
        band[value],
        works,
      );
      return (sales / growth - construction) / buyFactor();
    };
  } else if (kind === "expand") {
    const expand = result as Extract<ExpandCase, { status: "computed" }>;
    const houseUsd =
      Math.min(context.priceUsd, context.finished!.p50) * expand.houseFactor;
    const band = context.newApartmentPerM2!;
    maxPurchase = (value, works) =>
      expandMaxPurchase(
        houseUsd,
        expandParts(context, expand.plan.newM2, band[value], works)
          .contribution,
      );
  } else if (kind === "parking") {
    const parking = result as Extract<ParkingCase, { status: "computed" }>;
    maxPurchase = (value, works) =>
      parkingMaxPurchase(parking.netYearUsd[value], parking.capexUsd * works);
  } else {
    const finished = input.finished;
    if (finished === null)
      return { status: "unavailable", reason: "value_quantiles_missing" };
    const { scope } = scopeOf(context);
    const remodel = remodelCost(context, scope);
    maxPurchase =
      kind === "livein"
        ? (value, works) =>
            (finished[value] * (1 - DEFAULT_CLOSING_DISCOUNT) * buyFactor() -
              remodel * works) /
            buyFactor()
        : (value, works) =>
            ((finished[value] * (1 - DEFAULT_CLOSING_DISCOUNT) * sellFactor()) /
              requiredGrowth(FLIP.months) -
              remodel * works) /
            buyFactor();
  }

  const priceUsd = context.priceUsd;
  const scenarios: StressScenario[] = [];
  for (const value of STRESS_VALUE_QUANTILES)
    for (const worksFactor of STRESS_WORKS_FACTORS) {
      const max = Math.round(maxPurchase(value, worksFactor));
      scenarios.push({
        value,
        worksFactor,
        maxPurchaseUsd: max,
        closes: priceUsd <= max,
      });
    }
  const strict = scenarios.find(
    (scenario) =>
      scenario.value === STRICT_SCENARIO.value &&
      scenario.worksFactor === STRICT_SCENARIO.worksFactor,
  )!;
  const requiredDropUsd = Math.max(0, priceUsd - strict.maxPurchaseUsd);
  return {
    status: "computed",
    version: DEAL_STRESS_VERSION,
    kind,
    priceUsd,
    scenarios,
    closing: scenarios.filter((scenario) => scenario.closes).length,
    strict,
    passes: strict.closes,
    requiredDropUsd,
    requiredDrop: priceUsd > 0 ? requiredDropUsd / priceUsd : 0,
  };
}
