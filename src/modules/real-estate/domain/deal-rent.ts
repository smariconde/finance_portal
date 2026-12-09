import type { AvmBand } from "./avm-comparable";
import {
  dealInputHash,
  LIVES_IN,
  remodelCost,
  scopeOf,
  type DealContext,
  type DealGap,
} from "./deal-cases";
import { PARKING, RENTAL, type RemodelScope } from "./deal-parameters";
import { buyFactor, type DealParameters } from "./deal-settings";

/**
 * Comprar para alquilar (`deal-rent-1.0.0`, `F13-30`): la vivienda se deja en
 * condiciones con la misma obra que pide su estado y se alquila; una cochera
 * en venta se alquila como está.
 *
 * - **Cuánto se cobra**: una vivienda, lo que el modelo de los avisos de
 *   alquiler guardados dice para una así en su barrio; una cochera, el alquiler
 *   de la playa (`PARKING`), con su ocupación y sus gastos.
 * - **Dónde**: sólo con tres avisos parecidos en el barrio o los que lo tocan
 *   —alquileres de la mitad al doble de superficie, o cocheras en venta—. Sin
 *   eso el modelo extrapolaba y rendían más las casas enormes y las afueras.
 * - **Precio máximo**: el que deja la renta neta que pide el owner
 *   (`rentYield`) sobre todo lo invertido. No hay reventa: si el precio sube, es de más.
 */
export const DEAL_RENT_VERSION = "deal-rent-1.0.0";

export type RentMarket = {
  /** El alquiler mensual en dólares; `null` sin banda o sin tipo de cambio. */
  readonly monthlyUsd: AvmBand | null;
  readonly basis: "listings" | "declared";
  /** Avisos detrás del alquiler; `null` si es el declarado. */
  readonly n: number | null;
  /** Avisos parecidos en el barrio y los que lo tocan; `null` sin barrio. */
  readonly peers: number | null;
};

export type RentCase =
  | { readonly status: "unavailable"; readonly gaps: readonly DealGap[] }
  | {
      readonly status: "computed";
      readonly version: typeof DEAL_RENT_VERSION;
      readonly inputHash: string;
      readonly market: RentMarket & {
        readonly monthlyUsd: AvmBand;
        readonly peers: number;
      };
      /** La obra antes de alquilar; una cochera no lleva. */
      readonly scope: RemodelScope | null;
      readonly worksUsd: number;
      readonly occupancy: number;
      readonly expensesPct: number;
      /** Alquiler neto por año, según lo que pague el inquilino. */
      readonly netYearUsd: AvmBand;
      /** Renta neta sobre todo lo invertido, al precio pedido. */
      readonly netYield: number;
    };

/** El precio de compra más alto para una renta neta y una obra. */
export function rentMaxPurchase(
  netYearUsd: number,
  worksUsd: number,
  p: DealParameters,
): number {
  return (netYearUsd / p.rentYield - worksUsd) / buyFactor(p);
}

/** La renta neta por año sobre todo lo invertido. */
export function rentYieldOf(
  netYearUsd: number,
  priceUsd: number,
  worksUsd: number,
  p: DealParameters,
): number {
  return netYearUsd / (priceUsd * buyFactor(p) + worksUsd);
}

export function rentCase(context: DealContext, market: RentMarket): RentCase {
  const isParking = context.propertyType === "parking";
  if (!isParking && !LIVES_IN.has(context.propertyType))
    return { status: "unavailable", gaps: ["not_applicable"] };
  const gaps: DealGap[] = [];
  if (context.priceUsd === null || !(context.priceUsd > 0))
    gaps.push("no_price");
  if (!isParking) {
    if (context.coveredAreaM2 === null || !(context.coveredAreaM2 > 0))
      gaps.push("no_covered_area");
    if (context.icc === null) gaps.push("fx_unavailable");
  }
  if (market.peers === null || market.peers < RENTAL.minPeers)
    gaps.push(isParking ? "no_parking_market" : "no_rent_market");
  else if (market.monthlyUsd === null)
    gaps.push(isParking ? "fx_unavailable" : "no_rent_market");
  if (gaps.length > 0) return { status: "unavailable", gaps };

  const monthly = market.monthlyUsd!;
  const p = context.parameters;
  const occupancy = isParking ? p.parkingOccupancy : p.rentOccupancy;
  const expensesPct = isParking ? p.parkingExpenses : p.rentExpenses;
  const netYear = (usd: number) => usd * 12 * occupancy * (1 - expensesPct);
  const scope = isParking ? null : scopeOf(context).scope;
  const works = scope === null ? 0 : remodelCost(context, scope);
  return {
    status: "computed",
    version: DEAL_RENT_VERSION,
    inputHash: dealInputHash(
      "rent",
      DEAL_RENT_VERSION,
      context,
      {
        rental: RENTAL.version,
        parking: PARKING.version,
        rent: [monthly.p25, monthly.p50, monthly.p75]
          .map((usd) => usd.toFixed(4))
          .join("/"),
        peers: String(market.peers),
      },
      isParking ? ["parkingOccupancy", "parkingExpenses"] : [],
    ),
    market: { ...market, monthlyUsd: monthly, peers: market.peers! },
    scope,
    worksUsd: Math.round(works),
    occupancy,
    expensesPct,
    netYearUsd: {
      p25: Math.round(netYear(monthly.p25)),
      p50: Math.round(netYear(monthly.p50)),
      p75: Math.round(netYear(monthly.p75)),
    },
    netYield: rentYieldOf(netYear(monthly.p50), context.priceUsd!, works, p),
  };
}
