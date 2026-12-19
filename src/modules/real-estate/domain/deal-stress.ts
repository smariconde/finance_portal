import {
  developResidual,
  remodelCost,
  scopeOf,
  type DealContext,
  type DevelopCase,
  type FlipCase,
  type LiveInCase,
} from "./deal-cases";
import { expandMaxPurchase, expandParts, type ExpandCase } from "./deal-expand";
import type { DealKind } from "./deal-kinds";
import { parkingMaxPurchase, type ParkingCase } from "./deal-parking";
import { rentMaxPurchase, rentYieldOf, type RentCase } from "./deal-rent";
import type { AvmBand } from "./avm-comparable";
import {
  buyFactor,
  flipMonths,
  requiredGrowth,
  resaleValueAt,
  scheduledWorksDiscount,
  sellFactor,
  STRICT_VALUE,
  strictWorksFactorOf,
} from "./deal-settings";

/**
 * Si un caso aguanta un mercado peor (`deal-stress-3.1.0`, `F13-17`). Seis
 * escenarios: el valor al p25, p50 o p75, por la obra al costo o un 25 % más
 * cara. Lo que se mueve entre p25 y p75 es el precio de la casa en vivir y
 * flip, el del departamento nuevo en desarrollo y ampliar, y el alquiler en
 * alquilar y cochera.
 *
 * - **Escenario estricto**: p50 y obra +25 % (owner, 2026-12-02, con la tabla).
 *   Un caso **pasa** sólo si ahí el precio pedido no supera el precio máximo
 *   de compra; si no, se dice cuánto tiene que bajar. Ese máximo es también el
 *   punto de retirada de una negociación: una sola cifra por caso.
 * - **Precio máximo**: vivir, el que iguala comprarla con la obra hecha; los
 *   negocios que venden, el que hace crecer lo invertido al 15 % anual en
 *   dólares durante su plazo (`2.0.0`, `F13-27`); los que rentan, el que deja
 *   la renta neta que se les pide sobre lo invertido.
 *
 * `3.0.0` (`F13-30`) vende la casa al valor que deja su obra
 * (`resale-value-1.0.0`) en un plazo según el alcance, y suma alquilar: de 947
 * viviendas pasan 59 flips y unas 35 para alquilar; antes pasaban 2. Se calcula
 * al leer, en dólares enteros, y no entra en el hash de ningún caso.
 *
 * `3.1.0` (`F13-32`) lee con los parámetros del owner el retorno, la renta, el
 * colchón de la obra y la baja que está dispuesto a pedir, y dice la renta neta
 * de alquilar en el escenario que decide.
 *
 * `4.0.0` (`F15-13`): los negocios que construyen pagan en su momento
 * (`build-schedule-cordoba-1.0.0`). El lote y la demolición, el primer día; la
 * obra con sus costos blandos, pareja entre los meses 6 y 24 de 30; la venta,
 * al final. `3.x` pagaba toda la obra el primer día y le pedía el retorno
 * durante todo el plazo. Desarrollar y ampliar se estresan con el colchón de
 * obra nueva (`newWorksOverrun`, 10 %); las reformas y la playa, con el de
 * siempre (`worksOverrun`, 25 %).
 */
export const DEAL_STRESS_VERSION = "deal-stress-4.0.0";

export const STRESS_VALUE_QUANTILES = ["p25", "p50", "p75"] as const;
export type StressQuantile = (typeof STRESS_VALUE_QUANTILES)[number];

export type StressScenario = {
  readonly value: StressQuantile;
  readonly worksFactor: number;
  readonly maxPurchaseUsd: number;
  readonly closes: boolean;
  /** El que decide si el caso pasa. */
  readonly strict: boolean;
};

export type DealStress =
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_STRESS_VERSION;
      readonly kind: DealKind;
      readonly priceUsd: number;
      readonly scenarios: readonly StressScenario[];
      /**
       * Cuántos escenarios hay (tres o seis, según el colchón de obra). Va
       * aparte porque la corrida de evaluación (`F15-03`) guarda el estrés sin
       * los escenarios: sólo la ficha los muestra.
       */
      readonly scenarioCount: number;
      /** Cuántos cierran. */
      readonly closing: number;
      readonly strict: StressScenario;
      /** Si cierra en el estricto. */
      readonly passes: boolean;
      /** Cuánto tiene que bajar el precio para cerrar en el estricto; 0 si pasa. */
      readonly requiredDropUsd: number;
      /** La misma baja sobre el precio pedido, como fracción. */
      readonly requiredDrop: number;
      /** La baja que el owner está dispuesto a pedir. */
      readonly almostWithin: number;
      /** Alquilar: la renta neta por año en el escenario estricto, al precio pedido. */
      readonly rentYield: number | null;
    }
  | { readonly status: "unavailable"; readonly reason: "case_unavailable" };

/** Todos los casos de un inmueble, calculados o con sus huecos. */
export type DealCases = {
  readonly livein: LiveInCase;
  readonly flip: FlipCase;
  readonly rent: RentCase;
  readonly develop: DevelopCase;
  readonly expand: ExpandCase;
  readonly parking: ParkingCase;
};

/**
 * Las palancas con que se evalúa el precio máximo de un caso. `value` lee una
 * altura de una banda —del valor en vivir, flip, desarrollo y ampliar; del
 * alquiler neto en alquilar y cochera—; `worksFactor` multiplica la obra; y
 * `rentScale` el alquiler neto (alquilar y cochera). El estrés las usa en sus
 * cuantiles y `deal-breakeven` las mueve de a una (`F15-02`).
 */
export type MaxPurchaseLevers = {
  readonly value: (band: AvmBand) => number;
  readonly worksFactor: number;
  readonly rentScale: number;
};

export type MaxPurchase = (levers: MaxPurchaseLevers) => number;

/** Una altura con nombre de una banda. */
export const atQuantile =
  (quantile: StressQuantile) =>
  (band: AvmBand): number =>
    band[quantile];

/**
 * El precio máximo de un caso calculado, según sus palancas, o `null` sin
 * caso. Los parámetros salen del contexto: cambiarlos es pasar otro contexto.
 */
export function maxPurchaseOf(
  kind: DealKind,
  context: DealContext,
  cases: DealCases,
): MaxPurchase | null {
  const p = context.parameters;
  switch (kind) {
    case "livein":
    case "flip": {
      const result = cases[kind];
      const { band } = context;
      if (result.status !== "computed" || band === null) return null;
      const { scope } = scopeOf(context);
      const remodel = remodelCost(context, scope);
      const perSale =
        kind === "livein"
          ? buyFactor(p)
          : sellFactor(p) / requiredGrowth(flipMonths(scope, p), p);
      return ({ value, worksFactor }) =>
        (resaleValueAt(band, value(band), scope, p) *
          (1 - p.closingDiscount) *
          perSale -
          remodel * worksFactor) /
        buyFactor(p);
    }
    case "rent": {
      const result = cases.rent;
      if (result.status !== "computed") return null;
      return ({ value, worksFactor, rentScale }) =>
        rentMaxPurchase(
          value(result.netYearUsd) * rentScale,
          result.worksUsd * worksFactor,
          p,
        );
    }
    case "develop": {
      const result = cases.develop;
      const band = context.newApartmentPerM2;
      if (result.status !== "computed" || band === null) return null;
      const growth = requiredGrowth(p.developMonths, p);
      const works = scheduledWorksDiscount(p.developMonths, p);
      return ({ value, worksFactor }) => {
        const { sales, construction, demolition } = developResidual(
          context,
          result.buildableM2,
          value(band),
          worksFactor,
        );
        return (
          (sales / growth - (construction - demolition) * works - demolition) /
          buyFactor(p)
        );
      };
    }
    case "expand": {
      const result = cases.expand;
      const band = context.newApartmentPerM2;
      if (result.status !== "computed" || band === null) return null;
      return ({ value, worksFactor }) =>
        expandMaxPurchase(
          Math.min(context.priceUsd!, context.band!.p50) * result.houseFactor,
          expandParts(context, result.plan.newM2, value(band), worksFactor)
            .contribution,
          p,
        );
    }
    case "parking": {
      const result = cases.parking;
      if (result.status !== "computed") return null;
      return ({ value, worksFactor, rentScale }) =>
        parkingMaxPurchase(
          value(result.netYearUsd) * rentScale,
          result.capexUsd * worksFactor,
          p,
        );
    }
  }
}

export function dealStress(input: {
  readonly kind: DealKind;
  readonly context: DealContext;
  readonly cases: DealCases;
}): DealStress {
  const { kind, context } = input;
  const { priceUsd } = context;
  const maxPurchase = maxPurchaseOf(kind, context, input.cases);
  if (maxPurchase === null || priceUsd === null)
    return { status: "unavailable", reason: "case_unavailable" };

  const p = context.parameters;
  const strictWorks = strictWorksFactorOf(kind, p);
  // Sin colchón la obra sale lo que sale: un solo renglón.
  const worksFactors = strictWorks === 1 ? [1] : [1, strictWorks];
  const scenarios: StressScenario[] = [];
  for (const value of STRESS_VALUE_QUANTILES)
    for (const worksFactor of worksFactors) {
      const max = Math.round(
        maxPurchase({ value: atQuantile(value), worksFactor, rentScale: 1 }),
      );
      scenarios.push({
        value,
        worksFactor,
        maxPurchaseUsd: max,
        closes: priceUsd <= max,
        strict: value === STRICT_VALUE && worksFactor === strictWorks,
      });
    }
  const strict = scenarios.find((scenario) => scenario.strict)!;
  const requiredDropUsd = Math.max(0, priceUsd - strict.maxPurchaseUsd);
  const { rent } = input.cases;
  return {
    status: "computed",
    version: DEAL_STRESS_VERSION,
    kind,
    priceUsd,
    scenarios,
    scenarioCount: scenarios.length,
    closing: scenarios.filter((scenario) => scenario.closes).length,
    strict,
    passes: strict.closes,
    requiredDropUsd,
    requiredDrop: priceUsd > 0 ? requiredDropUsd / priceUsd : 0,
    almostWithin: p.almostWithin,
    rentYield:
      kind === "rent" && rent.status === "computed"
        ? rentYieldOf(
            rent.netYearUsd[STRICT_VALUE],
            priceUsd,
            rent.worksUsd * strictWorks,
            p,
          )
        : null,
  };
}
