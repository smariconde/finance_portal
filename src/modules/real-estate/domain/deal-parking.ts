import { dealInputHash, type DealContext, type DealGap } from "./deal-cases";
import { BUSINESS_TERMS, DEVELOPMENT, PARKING } from "./deal-parameters";
import { buyFactor, type DealParameters } from "./deal-settings";
import type { PropertyType } from "./listing-capture";
import {
  hasParkingDemand,
  PARKING_DEMAND_VERSION,
  type ParkingDemand,
} from "./parking-demand";

/**
 * Playa de cocheras mensuales (`deal-parking-1.1.0`, `F13-24`, owner 2026-12-07
 * con la tabla medida): se demuele lo que haya y el lote se alquila por plaza.
 *
 * - **Plazas**: el terreno ÷ `parkingSpaceM2`, que incluye circulación. Con
 *   menos de diez no hay caso: es el tamaño desde el que rige la Ord. 12625.
 * - **Descubierta**, lo más barato que admite la ordenanza para una playa
 *   mensual; en el barrio Centro, con techo sobre los boxes. Es una
 *   aproximación: el radio céntrico lo define otra norma que no se leyó.
 * - **Dónde**: sólo con edificios alrededor (`parking-demand-1.0.0`, `F15-07`):
 *   300 unidades en tres edificios o más a 300 m (`low_parking_demand`). `1.0.0`
 *   pedía tres cocheras en venta en el barrio o los que lo tocan, que mide
 *   oferta y dejaba pasar terrenos sin un edificio cerca. Sin un punto propio o
 *   sin la capa, la demanda no se sabe (`parking_demand_unknown`).
 * - **Alquiler**: el declarado, hasta que haya 30 avisos propios.
 *
 * Cuando lo único que falta es esa demanda, el caso sigue sin calcularse —no
 * compite ni entra en tesis o alertas— pero lleva la cuenta **supuesta**
 * (`assumed`, `F15-19`): lo que daría si las plazas se alquilaran. Un hospital o
 * una terminal también llenan una playa y no son departamentos: lo dice quien
 * mira la zona.
 *
 * No se vende: rinde para siempre, así que el precio máximo es el que deja el
 * alquiler neto en la renta que pide el owner (`parkingYield`) sobre todo lo
 * invertido.
 */
export const DEAL_PARKING_VERSION = "deal-parking-1.1.0";

const OWN_LOT: ReadonlySet<PropertyType> = new Set(["house", "ph", "land"]);

export const RENT_QUANTILES = ["p25", "p50", "p75"] as const;
export type RentQuantile = (typeof RENT_QUANTILES)[number];

/** El alquiler mensual de una plaza, en dólares. */
export type ParkingRent = {
  readonly basis: "declared" | "listings";
  /** Avisos detrás de la banda; `null` si es el declarado. */
  readonly n: number | null;
  readonly usdPerMonth: Readonly<Record<RentQuantile, number>>;
};

export type ParkingMarket = {
  /** `null` sin tipo de cambio. */
  readonly rent: ParkingRent | null;
  /** Los edificios alrededor; `null` sin un punto propio o sin la capa. */
  readonly demand: ParkingDemand | null;
  readonly roofRequired: boolean;
};

export type ComputedParkingCase = {
  readonly status: "computed";
  readonly version: typeof DEAL_PARKING_VERSION;
  readonly inputHash: string;
  readonly spaces: number;
  readonly roofed: boolean;
  readonly rent: ParkingRent;
  /** Los edificios alrededor; `null` sólo en una cuenta supuesta. */
  readonly demand: ParkingDemand | null;
  readonly demolitionUsd: number;
  /** Demolición, piso, portón y, si corresponde, techo. */
  readonly capexUsd: number;
  /** Alquiler neto por año, según lo que pague cada plaza. */
  readonly netYearUsd: Readonly<Record<RentQuantile, number>>;
  /** Alquiler neto sobre todo lo invertido, al precio pedido. */
  readonly yieldOnCost: number;
  /** Años en recuperar la obra, sin el lote. */
  readonly paybackYears: number;
  readonly maxPurchaseUsd: number;
};

export type ParkingCase =
  | {
      readonly status: "unavailable";
      readonly gaps: readonly DealGap[];
      /** La cuenta si las plazas se alquilaran: sólo falta demanda comprobada. */
      readonly assumed?: ComputedParkingCase;
    }
  | ComputedParkingCase;

/** El precio de compra más alto para un alquiler neto y una obra. */
export function parkingMaxPurchase(
  netYearUsd: number,
  capexUsd: number,
  p: DealParameters,
): number {
  return (netYearUsd / p.parkingYield - capexUsd) / buyFactor(p);
}

export function parkingCase(
  context: DealContext,
  market: ParkingMarket,
): ParkingCase {
  const unavailable = (...gaps: DealGap[]): ParkingCase => ({
    status: "unavailable",
    gaps,
  });
  if (!OWN_LOT.has(context.propertyType)) return unavailable("no_own_lot");
  if (context.purchasedObject.kind !== "whole_parcel")
    return unavailable(
      context.purchasedObject.kind === "horizontal_property_unit"
        ? "horizontal_property_unit"
        : "no_own_lot",
    );
  const { envelope } = context;
  if (envelope === null) return unavailable("no_location");
  const gaps: DealGap[] = [];
  if (context.priceUsd === null || !(context.priceUsd > 0))
    gaps.push("no_price");
  if (envelope.status === "unavailable") gaps.push(envelope.reason);
  if (market.demand === null) gaps.push("parking_demand_unknown");
  else if (!hasParkingDemand(market.demand)) gaps.push("low_parking_demand");
  if (market.rent === null) gaps.push("fx_unavailable");
  const p = context.parameters;
  const landM2 =
    envelope.status === "computed" ? Number(envelope.landAreaM2) : 0;
  const spaces = Math.floor(landM2 / p.parkingSpaceM2);
  if (envelope.status === "computed") {
    if (landM2 > DEVELOPMENT.maxLotM2) gaps.push("lot_too_large");
    else if (spaces < PARKING.minSpaces) gaps.push("lot_too_small");
  }
  if (
    gaps.some(
      (gap) => gap !== "low_parking_demand" && gap !== "parking_demand_unknown",
    )
  )
    return unavailable(...gaps);

  const rent = market.rent!;
  const priceUsd = context.priceUsd!;
  // Como en el desarrollo: sin cubierta publicada, se supone nada que demoler.
  const demolition =
    context.propertyType === "land"
      ? 0
      : (context.coveredAreaM2 ?? 0) * p.demolition;
  const capex =
    demolition +
    landM2 * p.parkingGround +
    p.parkingGate +
    (market.roofRequired ? spaces * PARKING.boxM2 * p.parkingRoof : 0);
  const netAt = (quantile: RentQuantile) =>
    spaces *
    rent.usdPerMonth[quantile] *
    12 *
    p.parkingOccupancy *
    (1 - p.parkingExpenses);
  const cost = priceUsd * buyFactor(p) + capex;
  const result: ComputedParkingCase = {
    status: "computed",
    version: DEAL_PARKING_VERSION,
    inputHash: dealInputHash("parking", DEAL_PARKING_VERSION, context, {
      parking: PARKING.version,
      terms: BUSINESS_TERMS.version,
      rent: RENT_QUANTILES.map((q) => rent.usdPerMonth[q].toFixed(4)).join("/"),
      demand:
        market.demand === null
          ? "unknown"
          : `${PARKING_DEMAND_VERSION}/${market.demand.units}/${market.demand.buildings}`,
      roof: String(market.roofRequired),
    }),
    spaces,
    roofed: market.roofRequired,
    rent,
    demand: market.demand,
    demolitionUsd: Math.round(demolition),
    capexUsd: Math.round(capex),
    netYearUsd: {
      p25: Math.round(netAt("p25")),
      p50: Math.round(netAt("p50")),
      p75: Math.round(netAt("p75")),
    },
    yieldOnCost: netAt("p50") / cost,
    paybackYears: capex / netAt("p50"),
    maxPurchaseUsd: Math.round(parkingMaxPurchase(netAt("p50"), capex, p)),
  };
  return gaps.length === 0
    ? result
    : { status: "unavailable", gaps, assumed: result };
}
