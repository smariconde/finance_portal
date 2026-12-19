import type { BuildableEnvelope } from "./buildable-envelope";
import {
  dealInputHash,
  unitLimitInput,
  type DealContext,
  type DealGap,
} from "./deal-cases";
import {
  BUILD_SCHEDULE,
  BUSINESS_TERMS,
  DEVELOPMENT,
  EXPANSION,
} from "./deal-parameters";
import {
  buyFactor,
  requiredGrowth,
  scheduledWorksDiscount,
  sellFactor,
  STRICT_VALUE,
  strictWorksFactorOf,
  type DealParameters,
} from "./deal-settings";
import type { PropertyType } from "./listing-capture";

/**
 * Ampliar sin demoler (`deal-expand-1.0.0`, `F13-22`, owner 2026-12-07 con la
 * tabla medida): la casa queda en pie y en el patio se construyen unidades
 * nuevas de 60 m², planta baja y a lo sumo un piso con escalera.
 *
 * - **Cuántas entran**: el FOS libre (huella máxima menos la cubierta, como si
 *   la casa fuera de una planta: los avisos no dicen cuántas tiene) da las
 *   unidades por planta; por las plantas que admite la zona, hasta dos; y sin
 *   pasar el construible que sobra ni, con la casa, el tope de unidades de la
 *   zona (`1.1.0`, `F13-23`). Sobre la casa no se construye: no se sabe
 *   si la estructura aguanta.
 * - **La casa** se vende como está, sin obra, a lo que se pagó o a su p50 si
 *   es menor, y sin el patio que ocupan las unidades (`houseFactor`).
 * - **Las unidades** se venden enteras —no hay circulación común— a lo que pide
 *   un departamento nuevo en el barrio; cuestan obra nueva con costos blandos.
 * - Si en el escenario estricto las unidades no dejan nada, no hay caso
 *   (`units_leave_nothing`). Sin esa regla el caso le ganaría siempre al flip
 *   sólo por revender la casa a lo que se pagó.
 *
 * El precio máximo es el que hace crecer lo invertido al retorno exigido en
 * `expandMonths`, como los otros negocios de `deal-stress`.
 *
 * `1.2.0` (`F15-13`): la obra se paga en su momento
 * (`build-schedule-cordoba-1.0.0`) y no el primer día, y el escenario
 * estricto que decide si las unidades dejan algo usa el colchón de obra nueva
 * (`newWorksOverrun`), no el de una reforma.
 */
export const DEAL_EXPAND_VERSION = "deal-expand-1.2.0";

const EXPANDS: ReadonlySet<PropertyType> = new Set(["house", "ph"]);

export type ExpandPlan = {
  readonly units: number;
  readonly floors: number;
  /** El patio que ocupan las unidades en planta baja. */
  readonly groundM2: number;
  readonly newM2: number;
  /** El FOS que deja libre la casa, supuesta en una planta. */
  readonly freeFootprintM2: number;
  /** El construible que sobra sobre lo cubierto. */
  readonly surplusM2: number;
};

export type ExpandCase =
  | { readonly status: "unavailable"; readonly gaps: readonly DealGap[] }
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_EXPAND_VERSION;
      readonly inputHash: string;
      readonly months: number;
      readonly plan: ExpandPlan;
      readonly houseFactor: number;
      /** A cuánto se vende la casa como está, antes de descuento y gastos. */
      readonly houseUsd: number;
      readonly newPerM2P50: number;
      readonly netHouseUsd: number;
      readonly netUnitsUsd: number;
      /** Obra nueva con costos blandos, sin descontar: lo que se paga. */
      readonly constructionUsd: number;
      /**
       * Lo que dejan las unidades hoy: su venta y su obra pagada en su momento,
       * descontadas al retorno exigido.
       */
      readonly unitsContributionUsd: number;
      /** El precio de compra más alto, al p50 y con la obra al costo. */
      readonly maxPurchaseUsd: number;
    };

type ComputedEnvelope = Extract<BuildableEnvelope, { status: "computed" }>;

/** Cuántas unidades entran en el patio, o `null` si no entra ninguna. */
export function expandPlan(context: DealContext): ExpandPlan | null {
  const { envelope, coveredAreaM2 } = context;
  if (
    envelope === null ||
    envelope.status !== "computed" ||
    coveredAreaM2 === null ||
    !(coveredAreaM2 > 0)
  )
    return null;
  const unitM2 = DEVELOPMENT.typicalUnit.areaM2;
  const freeFootprintM2 = Number(envelope.footprintMaxM2) - coveredAreaM2;
  const surplusM2 = Number(envelope.buildableM2) - coveredAreaM2;
  const floors = Math.min(
    EXPANSION.maxFloors,
    envelope.floors ?? EXPANSION.maxFloors,
  );
  const units = Math.min(
    Math.floor(freeFootprintM2 / unitM2) * floors,
    Math.floor(surplusM2 / unitM2),
    // La casa que queda en pie ya es una de las que admite la zona.
    context.unitLimit?.status === "capped"
      ? context.unitLimit.maxUnits - 1
      : Number.POSITIVE_INFINITY,
  );
  if (!(units >= 1)) return null;
  return {
    units,
    floors: Math.min(floors, units),
    groundM2: Math.ceil(units / floors) * unitM2,
    newM2: units * unitM2,
    freeFootprintM2: Math.round(freeFootprintM2),
    surplusM2: Math.round(surplusM2),
  };
}

const net = (p: DealParameters) => (1 - p.closingDiscount) * sellFactor(p);

/** Las partes de la cuenta, para el caso y para su estrés. */
export function expandParts(
  context: DealContext,
  newM2: number,
  perM2: number,
  worksFactor = 1,
): {
  readonly sales: number;
  readonly construction: number;
  readonly contribution: number;
} {
  const p = context.parameters;
  const sales = newM2 * perM2 * net(p);
  const construction =
    newM2 *
    context.icc!.usdPerM2 *
    p.worksNew *
    (1 + p.softCosts) *
    worksFactor;
  return {
    sales,
    construction,
    contribution:
      sales / requiredGrowth(p.expandMonths, p) -
      construction * scheduledWorksDiscount(p.expandMonths, p),
  };
}

/** El precio de compra más alto con la casa vendida en `houseUsd`. */
export function expandMaxPurchase(
  houseUsd: number,
  contribution: number,
  p: DealParameters,
): number {
  return (
    ((houseUsd * net(p)) / requiredGrowth(p.expandMonths, p) + contribution) /
    buyFactor(p)
  );
}

export function expandCase(
  context: DealContext,
  /** Lo que vale la casa sin el patio ocupado sobre lo que vale con él, 0–1. */
  houseFactor = 1,
): ExpandCase {
  const unavailable = (...gaps: DealGap[]): ExpandCase => ({
    status: "unavailable",
    gaps,
  });
  if (!EXPANDS.has(context.propertyType)) return unavailable("not_applicable");
  if (context.purchasedObject.kind !== "whole_parcel")
    return unavailable(
      context.purchasedObject.kind === "horizontal_property_unit"
        ? "horizontal_property_unit"
        : "no_own_lot",
    );
  if (context.envelope === null) return unavailable("no_location");
  const gaps: DealGap[] = [];
  if (context.priceUsd === null) gaps.push("no_price");
  if (context.coveredAreaM2 === null || !(context.coveredAreaM2 > 0))
    gaps.push("no_covered_area");
  if (context.icc === null) gaps.push("fx_unavailable");
  if (context.band === null) gaps.push("finished_band_unavailable");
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
  if (gaps.length > 0) return unavailable(...gaps);

  const plan = expandPlan(context);
  if (plan === null) return unavailable("no_yard_surplus");
  const p = context.parameters;
  const band = context.newApartmentPerM2!;
  const strict = expandParts(
    context,
    plan.newM2,
    band[STRICT_VALUE],
    strictWorksFactorOf("expand", p),
  );
  if (!(strict.contribution > 0)) return unavailable("units_leave_nothing");

  const houseUsd = Math.min(context.priceUsd!, context.band!.p50) * houseFactor;
  const base = expandParts(context, plan.newM2, band.p50);
  return {
    status: "computed",
    version: DEAL_EXPAND_VERSION,
    inputHash: dealInputHash("expand", DEAL_EXPAND_VERSION, context, {
      expansion: EXPANSION.version,
      terms: BUSINESS_TERMS.version,
      schedule: BUILD_SCHEDULE.version,
      houseFactor: houseFactor.toFixed(6),
      ...unitLimitInput(context),
    }),
    months: p.expandMonths,
    plan,
    houseFactor,
    houseUsd: Math.round(houseUsd),
    newPerM2P50: band.p50,
    netHouseUsd: Math.round(houseUsd * net(p)),
    netUnitsUsd: Math.round(base.sales),
    constructionUsd: Math.round(base.construction),
    unitsContributionUsd: Math.round(base.contribution),
    maxPurchaseUsd: Math.round(
      expandMaxPurchase(houseUsd, base.contribution, p),
    ),
  };
}

/** El terreno que queda con la casa, en m². */
export function remainingLandM2(
  envelope: ComputedEnvelope,
  plan: ExpandPlan,
): number {
  return Number(envelope.landAreaM2) - plan.groundM2;
}
