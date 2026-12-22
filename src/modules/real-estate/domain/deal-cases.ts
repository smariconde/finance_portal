import { computeContentHash } from "@/modules/ingestion/domain/content-hash";

import type { AvmBand } from "./avm-comparable";
import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealKind } from "./deal-kinds";
import {
  DEAL_PARAMETERS_VERSION,
  DEVELOPMENT,
  REMODEL_SCOPES,
  type RemodelScope,
} from "./deal-parameters";
import {
  buyFactor,
  flipMonths,
  resaleValue,
  sellFactor,
  settingsInHash,
  worksMultiplier,
  type DealParameterKey,
  type DealParameters,
} from "./deal-settings";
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
 * `deal-livein-2.0.0` y `deal-flip-2.0.0` (`F13-30`) venden —o comparan contra
 * comprar— la casa al valor que deja su obra (`resale-value-1.0.0`), y el flip
 * dura según el alcance.
 *
 * Cada caso se calcula al leer con los parámetros del owner
 * (`deal-settings-1.0.0`) y lleva el hash de sus entradas, así una
 * cifra se puede reproducir. Es una estimación en `number`, como el valor de
 * referencia: los dólares salen enteros y los cocientes como fracción. Lo que
 * falta se nombra con su código; nunca se completa con cero.
 */
export const DEAL_LIVEIN_VERSION = "deal-livein-2.0.0";
export const DEAL_FLIP_VERSION = "deal-flip-2.0.0";
export const DEAL_DEVELOP_VERSION = "deal-develop-1.4.0";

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
  | "low_parking_demand"
  | "parking_demand_unknown"
  | "no_rent_market"
  | "lot_too_small"
  | "not_applicable";

/** Lo que necesitan los casos de un aviso, ya resuelto al leer. */
export type DealContext = {
  readonly listingKey: string;
  /** Con qué números se calcula; al hash entran sólo los que el owner cambió. */
  readonly parameters: DealParameters;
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
  /** La banda de la propia casa (total, en la base del segmento). */
  readonly band: (AvmBand & { readonly areaM2: number }) | null;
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
   * (`visit-remodel-scope-1.1.0`, `F13-10`). Sólo está cuando la visita
   * decide algo, así un aviso sin visitas conserva su hash.
   */
  readonly visitScope?: VisitScope;
};

type Unavailable = {
  readonly status: "unavailable";
  readonly gaps: readonly DealGap[];
};

export const LIVES_IN: ReadonlySet<PropertyType> = new Set([
  "house",
  "ph",
  "apartment",
]);
const OWN_LOT: ReadonlySet<PropertyType> = new Set(["house", "ph", "land"]);

const round = (value: number) => Math.round(value);

/** El alcance que sugiere el estado publicado; sin estado, un lavado de cara. */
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
    worksMultiplier(scope, context.parameters) *
    factor
  );
}

function remodelGaps(context: DealContext): DealGap[] {
  const gaps: DealGap[] = [];
  if (context.priceUsd === null) gaps.push("no_price");
  if (context.coveredAreaM2 === null || !(context.coveredAreaM2 > 0))
    gaps.push("no_covered_area");
  if (context.icc === null) gaps.push("fx_unavailable");
  if (context.band === null) gaps.push("finished_band_unavailable");
  return gaps;
}

/**
 * El hash de las entradas de un caso. `extra` lleva lo que un caso lee fuera
 * del contexto (`deal-expand`); sin él el hash es el de siempre.
 */
export function dealInputHash(
  kind: DealKind,
  rule: string,
  context: DealContext,
  extra?: Readonly<Record<string, string>>,
  /** Parámetros que este caso leyó y su clase no lee siempre. */
  alsoRead?: readonly DealParameterKey[],
): string {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { purchasedObject, unitLimit, parameters, ...hashed } = context;
  const settings = settingsInHash(kind, parameters, alsoRead);
  return computeContentHash({
    rule,
    parameters: DEAL_PARAMETERS_VERSION,
    context: hashed,
    ...(extra === undefined ? {} : { extra }),
    ...(settings === null ? {} : { settings }),
  });
}

// ── Vivir ───────────────────────────────────────────────────────────────────

export type LiveInScopeResult = {
  readonly scope: RemodelScope;
  readonly remodelUsd: number;
  /** Compra con sus gastos más la obra. */
  readonly ownCostUsd: number;
  /** Comprar la misma casa con esa obra ya hecha, con sus gastos. */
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
    };

export function liveInCase(context: DealContext): LiveInCase {
  if (!LIVES_IN.has(context.propertyType))
    return { status: "unavailable", gaps: ["not_applicable"] };
  const gaps = remodelGaps(context);
  if (gaps.length > 0) return { status: "unavailable", gaps };
  const p = context.parameters;
  const purchaseUsd = context.priceUsd! * buyFactor(p);
  const alternative = (s: RemodelScope) =>
    resaleValue(context.band!, "p50", s, p) *
    (1 - p.closingDiscount) *
    buyFactor(p);
  const { scope, basis } = scopeOf(context);
  const result = (s: RemodelScope): LiveInScopeResult => {
    const remodelUsd = remodelCost(context, s);
    const own = purchaseUsd + remodelUsd;
    const alt = alternative(s);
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
    inputHash: dealInputHash("livein", DEAL_LIVEIN_VERSION, context),
    purchaseUsd: round(purchaseUsd),
    defaultScope: scope,
    scopeBasis: basis,
    conditionKnown: context.condition !== "unknown",
    closingDiscount: p.closingDiscount,
    scopes: REMODEL_SCOPES.map(result),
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
      /** A cuánto se vende con la obra hecha, antes de descuento y gastos. */
      readonly resaleUsd: number;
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
  const p = context.parameters;
  const purchase = context.priceUsd! * buyFactor(p);
  const resale = resaleValue(context.band!, "p50", scope, p);
  const netSale = resale * (1 - p.closingDiscount) * sellFactor(p);
  const remodel = remodelCost(context, scope);
  const total = purchase + remodel;
  const margin = (netSale - total) / total;
  const breakEven = total / ((1 - p.closingDiscount) * sellFactor(p));
  const months = flipMonths(scope, p);
  return {
    status: "computed",
    version: DEAL_FLIP_VERSION,
    inputHash: dealInputHash("flip", DEAL_FLIP_VERSION, context),
    scope,
    scopeBasis: basis,
    months,
    closingDiscount: p.closingDiscount,
    purchaseUsd: round(purchase),
    remodelUsd: round(remodel),
    totalCostUsd: round(total),
    netSaleUsd: round(netSale),
    profitUsd: round(netSale - total),
    margin,
    annualMargin: annualized(margin, months),
    breakEvenUsd: round(breakEven),
    breakEvenUsdPerM2: round(breakEven / context.band!.areaM2),
    resaleUsd: round(resale),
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
  /** Obra nueva con costos blandos, más la demolición. */
  readonly construction: number;
  /** La demolición sola: se paga el primer día, antes que la obra. */
  readonly demolition: number;
  readonly residual: number;
} {
  const p = context.parameters;
  // Una casa se demuele entera; sin cubierta publicada, se supone nada que demoler.
  const demolishedM2 =
    context.propertyType === "land" ? 0 : (context.coveredAreaM2 ?? 0);
  const demolition = demolishedM2 * p.demolition;
  const sales =
    buildableM2 * p.sellable * perM2 * (1 - p.closingDiscount) * sellFactor(p);
  const construction =
    buildableM2 *
      context.icc!.usdPerM2 *
      p.worksNew *
      (1 + p.softCosts) *
      constructionFactor +
    demolition;
  return {
    sales,
    construction,
    demolition,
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
          context.parameters.sellable,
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
  const p = context.parameters;
  const icc = context.icc!.usdPerM2;
  const zoningBuildable = Number(envelope.buildableM2);
  const buildable = unitCappedM2(context, zoningBuildable);
  const base = developResidual(context, buildable, band.p50);
  return {
    status: "computed",
    version: DEAL_DEVELOP_VERSION,
    inputHash: dealInputHash(
      "develop",
      DEAL_DEVELOP_VERSION,
      context,
      unitLimitInput(context),
    ),
    buildableM2: buildable,
    cappedAtUnits:
      buildable < zoningBuildable && context.unitLimit?.status === "capped"
        ? context.unitLimit.maxUnits
        : null,
    sellableM2: round(buildable * p.sellable),
    newPerM2P50: band.p50,
    netSalesUsd: round(base.sales),
    constructionUsd: round(buildable * icc * p.worksNew),
    softCostsUsd: round(buildable * icc * p.worksNew * p.softCosts),
    demolitionUsd: round(
      (context.propertyType === "land" ? 0 : (context.coveredAreaM2 ?? 0)) *
        p.demolition,
    ),
    residualUsd: round(base.residual),
    maxOfferUsd: round(base.residual / buyFactor(p)),
    incidenceUsdPerM2:
      zoningBuildable > 0 ? round(context.priceUsd! / zoningBuildable) : null,
    barrioIncidence: context.barrioIncidence,
  };
}
