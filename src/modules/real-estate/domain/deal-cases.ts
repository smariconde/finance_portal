import { computeContentHash } from "@/modules/ingestion/domain/content-hash";

import type { AvmBand } from "./avm-comparable";
import type { BuildableEnvelope } from "./buildable-envelope";
import {
  DEAL_PARAMETERS_VERSION,
  DEFAULT_CLOSING_DISCOUNT,
  DEMOLITION,
  DEVELOPMENT,
  FLIP,
  REMODEL_SCOPE,
  REMODEL_SCOPES,
  TRANSACTION_COSTS,
  type RemodelScope,
} from "./deal-parameters";
import type { Condition, PropertyType } from "./listing-capture";
import { publishedConditionScope, type VisitScope } from "./listing-portfolio";
import { UNIT_DENSITY_VERSION, type UnitLimit } from "./declared-unit-density";
import type { PurchasedObject } from "./purchased-object";

/**
 * Tres de los cinco casos (`F13-08`, tanda 1; modelo §11): vivir, remodelar y
 * revender, y demoler y desarrollar. Renta y cocheras llegan en la tanda 2,
 * cuando el barrido junte avisos de alquiler.
 *
 * `deal-develop-1.1.0` (`F13-14`) nombra `lot_too_large` arriba de 2.500 m²
 * de terreno: un loteo no se lee como un edificio.
 *
 * `deal-develop-1.2.0` (`F13-15`) pide departamentos en venta en el barrio o
 * su zona antes de suponer que se venden departamentos nuevos
 * (`no_apartment_market`), valúa el departamento tipo con el valor de la
 * tierra del lote, y una incidencia sin superficie construible es `null`.
 *
 * `deal-develop-1.3.0` (`F13-19`) pide la parcela entera
 * (`purchased-object-1.0.0`): una unidad en propiedad horizontal no se demuele
 * sin las otras y se nombra `horizontal_property_unit`.
 *
 * `deal-develop-1.4.0` (`F13-23`) respeta cuántas viviendas admite la zona
 * (`unit-density-cordoba-1.0.0`): a lo sumo ese tope en departamentos tipo, y
 * sin caso donde no se admiten (`housing_not_admitted`).
 *
 * Cada caso se calcula al leer con los parámetros de
 * `deal-parameters-cordoba-1.0.0` y lleva el hash de sus entradas, así una
 * cifra se puede reproducir. Es una estimación en `number`, como el valor de
 * referencia: los dólares salen enteros y los cocientes como fracción. Lo que
 * falta se nombra con su código; nunca se completa con cero.
 */
export const DEAL_LIVEIN_VERSION = "deal-livein-1.0.0";
export const DEAL_FLIP_VERSION = "deal-flip-1.0.0";
export const DEAL_DEVELOP_VERSION = "deal-develop-1.4.0";

export const CLOSING_DISCOUNT_STEPS = [0, 0.05, 0.1] as const;

export type DealGap =
  | "no_price"
  | "no_covered_area"
  | "fx_unavailable"
  | "finished_band_unavailable"
  | "new_band_unavailable"
  | "no_apartment_market"
  | "no_own_lot"
  | "horizontal_property_unit"
  | "no_location"
  | "lot_too_large"
  | "land_area_missing"
  | "zoning_unknown"
  | "fos_not_published"
  | "fot_and_height_not_published"
  | "housing_not_admitted"
  | "no_yard_surplus"
  | "units_leave_nothing"
  | "no_parking_market"
  | "lot_too_small"
  | "not_applicable";

/** Lo que necesitan los casos de un aviso, ya resuelto al leer. */
export type DealContext = {
  readonly listingKey: string;
  readonly propertyType: PropertyType;
  /**
   * Qué se compra (`purchased-object-1.0.0`). No entra en el hash: vivir y
   * remodelar no lo leen, y un desarrollo calculado siempre es sobre la
   * parcela entera, así ningún hash congelado se mueve por él.
   */
  readonly purchasedObject: PurchasedObject;
  /**
   * Cuántas viviendas admite el lote (`unit-density-cordoba-1.0.0`). Tampoco
   * entra en el hash común: desarrollo y ampliar lo suman al suyo.
   */
  readonly unitLimit?: UnitLimit;
  readonly condition: Condition;
  /** Lo que se pide por la unidad, en dólares; `null` sin precio. */
  readonly priceUsd: number | null;
  readonly coveredAreaM2: number | null;
  /** El ICC-Cba en dólares; `null` sin tipo de cambio del mes. */
  readonly icc: {
    readonly month: string;
    readonly usdPerM2: number;
    readonly rateOn: string;
    readonly arsPerUsd: number;
  } | null;
  /**
   * La banda de la propia casa (total, en la base del segmento): terminada
   * pide su p75 (`finished-value-1.0.0`), y el p50 se muestra al lado.
   */
  readonly finished: {
    readonly p50: number;
    readonly p75: number;
    readonly areaM2: number;
  } | null;
  /** USD/m² de un departamento tipo a estrenar en el barrio del lote. */
  readonly newApartmentPerM2: AvmBand | null;
  /**
   * Departamentos en venta valuados en el barrio del lote y los que lo tocan
   * (`deal-develop-1.2.0`); `null` sin barrio.
   */
  readonly apartmentPeers: number | null;
  /** `null` cuando el inmueble no tiene lote propio o no tiene ubicación leída. */
  readonly envelope: BuildableEnvelope | null;
  /** Si hay una lectura de ubicación del aviso (`F13-06`). */
  readonly located: boolean;
  /** La mediana de incidencia de los lotes del barrio, con su `n`. */
  readonly barrioIncidence: {
    readonly medianUsdPerM2: number;
    readonly n: number;
    /** El barrio solo, o el barrio y los que lo tocan. */
    readonly scope: "barrio" | "zone";
  } | null;
  /**
   * El alcance que sugiere la última visita del owner
   * (`visit-remodel-scope-1.0.0`, `F13-10`). Sólo está cuando la visita
   * decide algo, así un aviso sin visitas conserva su hash.
   */
  readonly visitScope?: VisitScope;
};

type Unavailable = {
  readonly status: "unavailable";
  readonly gaps: readonly DealGap[];
};

const LIVES_IN: ReadonlySet<PropertyType> = new Set([
  "house",
  "ph",
  "apartment",
]);
const OWN_LOT: ReadonlySet<PropertyType> = new Set(["house", "ph", "land"]);

const round = (value: number) => Math.round(value);
/** Gastos y comisión del comprador sobre el precio: el precio × esto es lo que sale. */
export const buyFactor = () =>
  1 + TRANSACTION_COSTS.buyCostPct + TRANSACTION_COSTS.commissionPct;
export const sellFactor = () =>
  1 - TRANSACTION_COSTS.sellCostPct - TRANSACTION_COSTS.commissionPct;

/** El alcance que sugiere el estado publicado; sin estado, reciclaje. */
export function defaultScope(condition: Condition): RemodelScope {
  return publishedConditionScope(condition);
}

/** De dónde sale el alcance que usan vivir y remodelar. */
export type ScopeBasis = "published_condition" | "visit_rule" | "owner";

/** El alcance del caso: el de la visita si lo hay, si no el del estado publicado. */
export function scopeOf(
  context: Pick<DealContext, "condition" | "visitScope">,
): {
  readonly scope: RemodelScope;
  readonly basis: ScopeBasis;
} {
  if (context.visitScope !== undefined)
    return {
      scope: context.visitScope.scope,
      basis: context.visitScope.basis,
    };
  return {
    scope: defaultScope(context.condition),
    basis: "published_condition",
  };
}

export function remodelCost(
  context: DealContext,
  scope: RemodelScope,
  factor = 1,
): number {
  return (
    context.coveredAreaM2! *
    context.icc!.usdPerM2 *
    REMODEL_SCOPE.multipliers[scope] *
    factor
  );
}

function remodelGaps(context: DealContext): DealGap[] {
  const gaps: DealGap[] = [];
  if (context.priceUsd === null) gaps.push("no_price");
  if (context.coveredAreaM2 === null || !(context.coveredAreaM2 > 0))
    gaps.push("no_covered_area");
  if (context.icc === null) gaps.push("fx_unavailable");
  if (context.finished === null) gaps.push("finished_band_unavailable");
  return gaps;
}

/**
 * El hash de las entradas de un caso. `extra` lleva lo que un caso lee fuera
 * del contexto (`deal-expand`); sin él el hash es el de siempre.
 */
export function dealInputHash(
  rule: string,
  context: DealContext,
  extra?: Readonly<Record<string, string>>,
): string {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { purchasedObject, unitLimit, ...hashed } = context;
  return computeContentHash({
    rule,
    parameters: DEAL_PARAMETERS_VERSION,
    context: hashed,
    ...(extra === undefined ? {} : { extra }),
  });
}

// ── Vivir ───────────────────────────────────────────────────────────────────

export type LiveInScopeResult = {
  readonly scope: RemodelScope;
  readonly remodelUsd: number;
  /** Compra con sus gastos más la obra. */
  readonly ownCostUsd: number;
  /** Comprar la misma casa ya terminada, con sus gastos. */
  readonly alternativeUsd: number;
  /** `ownCost − alternative`: negativo es que remodelar sale menos. */
  readonly differenceUsd: number;
};

export type LiveInCase =
  | Unavailable
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_LIVEIN_VERSION;
      readonly inputHash: string;
      readonly purchaseUsd: number;
      readonly defaultScope: RemodelScope;
      readonly scopeBasis: ScopeBasis;
      readonly conditionKnown: boolean;
      readonly closingDiscount: number;
      readonly scopes: readonly LiveInScopeResult[];
      /** La diferencia del alcance sugerido si terminada pidiera el p50. */
      readonly differenceAtP50Usd: number;
      /**
       * El precio de compra más alto con el que el alcance sugerido sale igual
       * que comprarla terminada (`F13-09`): `(alternativa − obra) / compra`.
       */
      readonly maxPurchaseUsd: number;
      /** Diferencia del alcance sugerido: obra −25/0/+25 % × descuento 0/5/10 %. */
      readonly sensitivity: readonly {
        readonly remodelFactor: number;
        readonly cells: readonly {
          readonly discount: number;
          readonly differenceUsd: number;
        }[];
      }[];
      /** Meses de alquiler equivalentes: llegan con la banda de alquiler. */
      readonly rentMonths: null;
      readonly rentGap: "rent_band_unavailable";
    };

export function liveInCase(context: DealContext): LiveInCase {
  if (!LIVES_IN.has(context.propertyType))
    return { status: "unavailable", gaps: ["not_applicable"] };
  const gaps = remodelGaps(context);
  if (gaps.length > 0) return { status: "unavailable", gaps };
  const purchaseUsd = context.priceUsd! * buyFactor();
  const finished = context.finished!;
  const alternative = (discount: number, value = finished.p75) =>
    value * (1 - discount) * buyFactor();
  const { scope, basis } = scopeOf(context);
  const result = (s: RemodelScope): LiveInScopeResult => {
    const remodelUsd = remodelCost(context, s);
    const own = purchaseUsd + remodelUsd;
    const alt = alternative(DEFAULT_CLOSING_DISCOUNT);
    return {
      scope: s,
      remodelUsd: round(remodelUsd),
      ownCostUsd: round(own),
      alternativeUsd: round(alt),
      differenceUsd: round(own - alt),
    };
  };
  return {
    status: "computed",
    version: DEAL_LIVEIN_VERSION,
    inputHash: dealInputHash(DEAL_LIVEIN_VERSION, context),
    purchaseUsd: round(purchaseUsd),
    defaultScope: scope,
    scopeBasis: basis,
    conditionKnown: context.condition !== "unknown",
    closingDiscount: DEFAULT_CLOSING_DISCOUNT,
    scopes: REMODEL_SCOPES.map(result),
    differenceAtP50Usd: round(
      purchaseUsd +
        remodelCost(context, scope) -
        alternative(DEFAULT_CLOSING_DISCOUNT, finished.p50),
    ),
    maxPurchaseUsd: round(
      (alternative(DEFAULT_CLOSING_DISCOUNT) - remodelCost(context, scope)) /
        buyFactor(),
    ),
    sensitivity: [
      1 - REMODEL_SCOPE.sensitivity,
      1,
      1 + REMODEL_SCOPE.sensitivity,
    ].map((remodelFactor) => ({
      remodelFactor,
      cells: CLOSING_DISCOUNT_STEPS.map((discount) => ({
        discount,
        differenceUsd: round(
          purchaseUsd +
            remodelCost(context, scope, remodelFactor) -
            alternative(discount),
        ),
      })),
    })),
    rentMonths: null,
    rentGap: "rent_band_unavailable",
  };
}

// ── Remodelar y revender ────────────────────────────────────────────────────

export type FlipCase =
  | Unavailable
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_FLIP_VERSION;
      readonly inputHash: string;
      readonly scope: RemodelScope;
      readonly scopeBasis: ScopeBasis;
      readonly months: number;
      readonly closingDiscount: number;
      readonly purchaseUsd: number;
      readonly remodelUsd: number;
      readonly totalCostUsd: number;
      readonly netSaleUsd: number;
      readonly profitUsd: number;
      /** Ganancia sobre el costo total. */
      readonly margin: number;
      /** `(1 + margen)^(12 / meses) − 1`; `null` si el margen es −100 % o menos. */
      readonly annualMargin: number | null;
      /** El precio de venta terminado que deja ganancia cero, total y por m². */
      readonly breakEvenUsd: number;
      readonly breakEvenUsdPerM2: number;
      /** El precio de compra más alto que deja ganancia cero (`F13-09`). */
      readonly maxPurchaseUsd: number;
      /** Lo que pide terminada (p75) y la ganancia si pidiera el p50. */
      readonly finishedUsd: number;
      readonly profitAtP50Usd: number;
      /** Margen anual: obra −25/0/+25 % × meses −50/0/+50 %. */
      readonly sensitivity: readonly {
        readonly remodelFactor: number;
        readonly cells: readonly {
          readonly months: number;
          readonly annualMargin: number | null;
        }[];
      }[];
    };

function annualized(margin: number, months: number): number | null {
  if (!(margin > -1) || !(months > 0)) return null;
  return (1 + margin) ** (12 / months) - 1;
}

export function flipCase(context: DealContext): FlipCase {
  if (!LIVES_IN.has(context.propertyType))
    return { status: "unavailable", gaps: ["not_applicable"] };
  const gaps = remodelGaps(context);
  if (gaps.length > 0) return { status: "unavailable", gaps };
  const { scope, basis } = scopeOf(context);
  const purchase = context.priceUsd! * buyFactor();
  const finished = context.finished!;
  const netSaleOf = (value: number) =>
    value * (1 - DEFAULT_CLOSING_DISCOUNT) * sellFactor();
  const netSale = netSaleOf(finished.p75);
  const marginFor = (remodelFactor: number) => {
    const total = purchase + remodelCost(context, scope, remodelFactor);
    return (netSale - total) / total;
  };
  const remodel = remodelCost(context, scope);
  const total = purchase + remodel;
  const margin = (netSale - total) / total;
  const breakEven = total / ((1 - DEFAULT_CLOSING_DISCOUNT) * sellFactor());
  const steps = [
    FLIP.months * (1 - FLIP.monthsSensitivity),
    FLIP.months,
    FLIP.months * (1 + FLIP.monthsSensitivity),
  ];
  return {
    status: "computed",
    version: DEAL_FLIP_VERSION,
    inputHash: dealInputHash(DEAL_FLIP_VERSION, context),
    scope,
    scopeBasis: basis,
    months: FLIP.months,
    closingDiscount: DEFAULT_CLOSING_DISCOUNT,
    purchaseUsd: round(purchase),
    remodelUsd: round(remodel),
    totalCostUsd: round(total),
    netSaleUsd: round(netSale),
    profitUsd: round(netSale - total),
    margin,
    annualMargin: annualized(margin, FLIP.months),
    breakEvenUsd: round(breakEven),
    breakEvenUsdPerM2: round(breakEven / finished.areaM2),
    maxPurchaseUsd: round((netSale - remodel) / buyFactor()),
    finishedUsd: finished.p75,
    profitAtP50Usd: round(netSaleOf(finished.p50) - total),
    sensitivity: [
      1 - REMODEL_SCOPE.sensitivity,
      1,
      1 + REMODEL_SCOPE.sensitivity,
    ].map((remodelFactor) => ({
      remodelFactor,
      cells: steps.map((months) => ({
        months,
        annualMargin: annualized(marginFor(remodelFactor), months),
      })),
    })),
  };
}

// ── Demoler y desarrollar ───────────────────────────────────────────────────

export type DevelopCase =
  | Unavailable
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_DEVELOP_VERSION;
      readonly inputHash: string;
      /** Lo que se construye: la envolvente, o menos si el tope de unidades manda. */
      readonly buildableM2: number;
      /** El tope de unidades de la zona, sólo cuando recorta la envolvente. */
      readonly cappedAtUnits: number | null;
      readonly sellableM2: number;
      readonly newPerM2P50: number;
      readonly netSalesUsd: number;
      /** Obra nueva a 1,4× ICC, sin costos blandos. */
      readonly constructionUsd: number;
      /** Honorarios, permisos y comercialización: 15 % de la obra. */
      readonly softCostsUsd: number;
      readonly demolitionUsd: number;
      /** Lo que el desarrollo puede pagar por el lote después de su margen. */
      readonly residualUsd: number;
      /** El residual sin los gastos de compra: la oferta máxima por el aviso. */
      readonly maxOfferUsd: number;
      /** Precio pedido sobre m² construible; `null` sin superficie construible. */
      readonly incidenceUsdPerM2: number | null;
      readonly barrioIncidence: DealContext["barrioIncidence"];
      /** Residual: FOT −0,3/publicado/+0,3 × precio nuevo p25/p50/p75. */
      readonly sensitivity: readonly {
        readonly fot: string;
        readonly buildableM2: number;
        readonly cells: readonly {
          readonly quantile: "p25" | "p50" | "p75";
          readonly residualUsd: number;
        }[];
      }[];
    };

/**
 * Lo que un desarrollo puede pagar por el lote: ventas netas menos obra
 * (con costos blandos) y demolición, después del margen del desarrollador.
 * `constructionFactor` mueve la obra nueva y sus costos blandos, no la
 * demolición (`deal-stress` la sube 25 %).
 */
export function developResidual(
  context: DealContext,
  buildableM2: number,
  perM2: number,
  constructionFactor = 1,
): {
  readonly sales: number;
  readonly construction: number;
  readonly residual: number;
} {
  // Una casa se demuele entera; sin cubierta publicada, se supone nada que demoler.
  const demolishedM2 =
    context.propertyType === "land" ? 0 : (context.coveredAreaM2 ?? 0);
  const demolition = demolishedM2 * DEMOLITION.usdPerM2;
  const sales =
    buildableM2 *
    DEVELOPMENT.sellableEfficiency *
    perM2 *
    (1 - DEFAULT_CLOSING_DISCOUNT) *
    sellFactor();
  const construction =
    buildableM2 *
      context.icc!.usdPerM2 *
      REMODEL_SCOPE.newBuildMultiplier *
      (1 + DEVELOPMENT.softCostPct) *
      constructionFactor +
    demolition;
  return {
    sales,
    construction,
    residual: (sales - construction) / (1 + DEVELOPMENT.developerMargin),
  };
}

/**
 * Los m² que se construyen con el tope de unidades de la zona
 * (`deal-develop-1.4.0`, `F13-23`): a lo sumo ese tope en departamentos tipo,
 * con su parte de circulación común.
 */
function unitCappedM2(context: DealContext, buildableM2: number): number {
  return context.unitLimit?.status === "capped"
    ? Math.min(
        buildableM2,
        (context.unitLimit.maxUnits * DEVELOPMENT.typicalUnit.areaM2) /
          DEVELOPMENT.sellableEfficiency,
      )
    : buildableM2;
}

/** El tope de unidades como insumo del hash de desarrollo y ampliar. */
export function unitLimitInput(
  context: DealContext,
): Readonly<Record<string, string>> {
  const limit = context.unitLimit;
  return {
    density: UNIT_DENSITY_VERSION,
    unitLimit:
      limit === undefined
        ? "none"
        : limit.status === "capped"
          ? String(limit.maxUnits)
          : limit.status,
  };
}

export function developCase(context: DealContext): DevelopCase {
  if (!OWN_LOT.has(context.propertyType))
    return { status: "unavailable", gaps: ["no_own_lot"] };
  if (context.purchasedObject.kind !== "whole_parcel")
    return {
      status: "unavailable",
      gaps: [
        context.purchasedObject.kind === "horizontal_property_unit"
          ? "horizontal_property_unit"
          : "no_own_lot",
      ],
    };
  if (context.envelope === null)
    return { status: "unavailable", gaps: ["no_location"] };
  const gaps: DealGap[] = [];
  if (context.priceUsd === null) gaps.push("no_price");
  if (context.icc === null) gaps.push("fx_unavailable");
  if (
    context.apartmentPeers !== null &&
    context.apartmentPeers < DEVELOPMENT.minApartmentPeers
  )
    gaps.push("no_apartment_market");
  else if (context.newApartmentPerM2 === null)
    gaps.push("new_band_unavailable");
  if (context.envelope.status === "unavailable")
    gaps.push(context.envelope.reason);
  else if (Number(context.envelope.landAreaM2) > DEVELOPMENT.maxLotM2)
    gaps.push("lot_too_large");
  if (context.unitLimit?.status === "no_housing")
    gaps.push("housing_not_admitted");
  if (gaps.length > 0) return { status: "unavailable", gaps };
  const envelope = context.envelope as Extract<
    BuildableEnvelope,
    { status: "computed" }
  >;
  const band = context.newApartmentPerM2!;
  const residualFor = (buildableM2: number, perM2: number) =>
    developResidual(context, buildableM2, perM2);
  const icc = context.icc!.usdPerM2;
  const zoningBuildable = Number(envelope.buildableM2);
  const buildable = unitCappedM2(context, zoningBuildable);
  const base = residualFor(buildable, band.p50);
  return {
    status: "computed",
    version: DEAL_DEVELOP_VERSION,
    inputHash: dealInputHash(
      DEAL_DEVELOP_VERSION,
      context,
      unitLimitInput(context),
    ),
    buildableM2: buildable,
    cappedAtUnits:
      buildable < zoningBuildable && context.unitLimit?.status === "capped"
        ? context.unitLimit.maxUnits
        : null,
    sellableM2: round(buildable * DEVELOPMENT.sellableEfficiency),
    newPerM2P50: band.p50,
    netSalesUsd: round(base.sales),
    constructionUsd: round(buildable * icc * REMODEL_SCOPE.newBuildMultiplier),
    softCostsUsd: round(
      buildable *
        icc *
        REMODEL_SCOPE.newBuildMultiplier *
        DEVELOPMENT.softCostPct,
    ),
    demolitionUsd: round(
      (context.propertyType === "land" ? 0 : (context.coveredAreaM2 ?? 0)) *
        DEMOLITION.usdPerM2,
    ),
    residualUsd: round(base.residual),
    maxOfferUsd: round(base.residual / buyFactor()),
    incidenceUsdPerM2:
      zoningBuildable > 0 ? round(context.priceUsd! / zoningBuildable) : null,
    barrioIncidence: context.barrioIncidence,
    sensitivity: envelope.sensitivity.map((row) => {
      const rowM2 = unitCappedM2(context, Number(row.buildableM2));
      return {
        fot: row.fot,
        buildableM2: rowM2,
        cells: (["p25", "p50", "p75"] as const).map((quantile) => ({
          quantile,
          residualUsd: round(residualFor(rowM2, band[quantile]).residual),
        })),
      };
    }),
  };
}
