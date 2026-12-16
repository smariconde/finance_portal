import type { BestUse } from "../domain/best-use";
import type { ListingVerdict } from "../domain/best-use-verdict";
import type { PropertyType } from "../domain/listing-capture";
import type { LocationReading } from "../domain/listing-location";
import type { PortfolioStage } from "../domain/listing-portfolio";
import {
  LOCATION_PRECISIONS,
  locatesParcel,
  type LocationPrecision,
} from "../domain/location-precision";
import {
  opportunityVerdict,
  type RankedOpportunity,
  type UnrankedOpportunity,
} from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";

/**
 * Los avisos de la lista como puntos (`listing-map-1.1.0`, `F13-10`).
 *
 * Una casa es un punto: de los avisos de su unidad (`listing-units-1.0.0`)
 * se toma la lectura de ubicación más precisa que tenga punto, en el orden
 * de `location-precision-1.0.0`. Un punto `exact` ubica la parcela
 * (dirección geocodificada o pin propio); uno `block` es la cuadra o un pin
 * que el portal repite con otra dirección, y se dibuja como tal. Lo que sólo
 * tiene barrio, no tiene ubicación o todavía no se leyó no se dibuja: se
 * cuenta por motivo, nunca se inventa un punto en el centro del barrio.
 *
 * Desde `1.1.0` (`F13-31`) un punto lleva el veredicto de su mejor uso, como
 * en las tarjetas y la tabla, en vez de su lugar en la banda.
 */
export const LISTING_MAP_VERSION = "listing-map-1.1.0";

export type MapPointPrecision = "exact" | "block";

export type MapPoint = {
  readonly key: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly precision: LocationPrecision;
  readonly drawn: MapPointPrecision;
  readonly propertyType: PropertyType;
  readonly address: string | null;
  readonly barrio: string | null;
  readonly priceUsd: number | null;
  readonly verdict: ListingVerdict;
  readonly bestUse: BestUse | null;
  /** La etapa en la cartera del owner, o `null` si no la sigue. */
  readonly stage: PortfolioStage | null;
};

export type MapOmission = "neighborhood_only" | "unlocated" | "not_read";

export type ListingMap = {
  readonly version: typeof LISTING_MAP_VERSION;
  readonly points: readonly MapPoint[];
  readonly omitted: Readonly<Record<MapOmission, number>>;
  /** `[oeste, sur, este, norte]` de los puntos, o `null` sin puntos. */
  readonly bounds: readonly [number, number, number, number] | null;
};

const RANK = new Map<LocationPrecision, number>(
  LOCATION_PRECISIONS.map((precision, index) => [precision, index]),
);

function hasPoint(reading: LocationReading): boolean {
  return (
    reading.point !== null &&
    reading.precision !== "neighborhood_only" &&
    reading.precision !== "unlocated"
  );
}

/** La mejor lectura entre los avisos de la unidad; empate: la del propio aviso. */
function bestReading(
  key: string,
  market: ListingMarketReading,
  locations: ReadonlyMap<string, LocationReading>,
): LocationReading | null {
  const unitId = market.units.unitOf.get(key);
  const members =
    unitId === undefined ? [key] : (market.units.members.get(unitId) ?? [key]);
  const ordered = [key, ...members.filter((member) => member !== key)];
  let best: LocationReading | null = null;
  for (const member of ordered) {
    const reading = locations.get(member);
    if (reading === undefined) continue;
    if (
      best === null ||
      (hasPoint(reading) && !hasPoint(best)) ||
      (hasPoint(reading) === hasPoint(best) &&
        RANK.get(reading.precision)! < RANK.get(best.precision)!)
    )
      best = reading;
  }
  return best;
}

export function readListingMap(input: {
  readonly opportunities: readonly (RankedOpportunity | UnrankedOpportunity)[];
  readonly market: ListingMarketReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly stages: ReadonlyMap<string, PortfolioStage>;
}): ListingMap {
  const points: MapPoint[] = [];
  const omitted: Record<MapOmission, number> = {
    neighborhood_only: 0,
    unlocated: 0,
    not_read: 0,
  };
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;

  for (const item of input.opportunities) {
    const reading = bestReading(item.key, input.market, input.locations);
    if (reading === null) {
      omitted.not_read += 1;
      continue;
    }
    if (!hasPoint(reading)) {
      omitted[
        reading.precision === "neighborhood_only"
          ? "neighborhood_only"
          : "unlocated"
      ] += 1;
      continue;
    }
    const point = reading.point!;
    const facts = input.market.listings.get(item.key)?.revisions.at(-1)?.facts;
    const unitId = input.market.units.unitOf.get(item.key);
    const members =
      unitId === undefined
        ? [item.key]
        : (input.market.units.members.get(unitId) ?? [item.key]);
    const stage =
      members
        .map((member) => input.stages.get(member))
        .find((value) => value !== undefined) ?? null;
    points.push({
      key: item.key,
      latitude: point.latitude,
      longitude: point.longitude,
      precision: reading.precision,
      drawn: locatesParcel(reading.precision) ? "exact" : "block",
      propertyType: item.propertyType,
      address: facts?.addressDeclared ?? null,
      barrio: item.barrio,
      priceUsd: item.priceUsd,
      verdict: opportunityVerdict(item),
      bestUse: item.bestUse,
      stage,
    });
    west = Math.min(west, point.longitude);
    east = Math.max(east, point.longitude);
    south = Math.min(south, point.latitude);
    north = Math.max(north, point.latitude);
  }

  return {
    version: LISTING_MAP_VERSION,
    points,
    omitted,
    bounds: points.length === 0 ? null : [west, south, east, north],
  };
}
