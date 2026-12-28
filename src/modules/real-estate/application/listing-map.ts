import type { IndexBestUse } from "../domain/best-use";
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
  type IndexedOpportunity,
  type RankedOpportunity,
  type UnrankedOpportunity,
} from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";

/**
 * Los avisos de la lista como puntos (`listing-map-1.2.0`, `F13-10`).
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
 *
 * Desde `1.2.0` (`F15-23`) el encuadre deja afuera el 2 % más lejano de cada
 * lado: unos pocos pines mal puestos abrían el mapa sobre el campo.
 */
export const LISTING_MAP_VERSION = "listing-map-1.2.0";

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
  readonly bestUse: IndexBestUse | null;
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
  market: Pick<ListingMarketReading, "units">,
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

/**
 * Dónde se dibuja una casa: su punto o por qué no tiene (`F15-03`). La corrida
 * de evaluación lo guarda por unidad, así el mapa no relee las ubicaciones.
 */
export type MapPlacement =
  | {
      readonly kind: "point";
      readonly latitude: number;
      readonly longitude: number;
      readonly precision: LocationPrecision;
      readonly drawn: MapPointPrecision;
    }
  | { readonly kind: "omitted"; readonly reason: MapOmission };

export function mapPlacementOf(
  key: string,
  market: Pick<ListingMarketReading, "units">,
  locations: ReadonlyMap<string, LocationReading>,
): MapPlacement {
  const reading = bestReading(key, market, locations);
  if (reading === null) return { kind: "omitted", reason: "not_read" };
  if (!hasPoint(reading))
    return {
      kind: "omitted",
      reason:
        reading.precision === "neighborhood_only"
          ? "neighborhood_only"
          : "unlocated",
    };
  const point = reading.point!;
  return {
    kind: "point",
    latitude: point.latitude,
    longitude: point.longitude,
    precision: reading.precision,
    drawn: locatesParcel(reading.precision) ? "exact" : "block",
  };
}

export function readListingMap(input: {
  readonly opportunities: readonly (RankedOpportunity | UnrankedOpportunity)[];
  readonly market: ListingMarketReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly stages: ReadonlyMap<string, PortfolioStage>;
}): ListingMap {
  const { market } = input;
  return listingMapOf({
    opportunities: input.opportunities,
    placementOf: (key) => mapPlacementOf(key, market, input.locations),
    addressOf: (key) =>
      market.listings.get(key)?.revisions.at(-1)?.facts.addressDeclared ?? null,
    membersOf: (key) => {
      const unitId = market.units.unitOf.get(key);
      return unitId === undefined
        ? [key]
        : (market.units.members.get(unitId) ?? [key]);
    },
    stages: input.stages,
  });
}

/** El mapa con lo que ya se sabe de cada casa, venga del mercado o de una corrida. */
export function listingMapOf(input: {
  readonly opportunities: readonly IndexedOpportunity[];
  readonly placementOf: (key: string) => MapPlacement;
  readonly addressOf: (key: string) => string | null;
  readonly membersOf: (key: string) => readonly string[];
  readonly stages: ReadonlyMap<string, PortfolioStage>;
}): ListingMap {
  const points: MapPoint[] = [];
  const omitted: Record<MapOmission, number> = {
    neighborhood_only: 0,
    unlocated: 0,
    not_read: 0,
  };

  for (const item of input.opportunities) {
    const placement = input.placementOf(item.key);
    if (placement.kind === "omitted") {
      omitted[placement.reason] += 1;
      continue;
    }
    const stage =
      input
        .membersOf(item.key)
        .map((member) => input.stages.get(member))
        .find((value) => value !== undefined) ?? null;
    points.push({
      key: item.key,
      latitude: placement.latitude,
      longitude: placement.longitude,
      precision: placement.precision,
      drawn: placement.drawn,
      propertyType: item.propertyType,
      address: input.addressOf(item.key),
      barrio: item.barrio,
      priceUsd: item.priceUsd,
      verdict: opportunityVerdict(item),
      bestUse: item.bestUse,
      stage,
    });
  }

  return {
    version: LISTING_MAP_VERSION,
    points,
    omitted,
    bounds: boundsOf(points),
  };
}

/** Con menos puntos cada uno cuenta y el encuadre los incluye a todos. */
const TRIM_FROM_POINTS = 50;
const TRIM_FRACTION = 0.02;

function boundsOf(points: readonly MapPoint[]): ListingMap["bounds"] {
  if (points.length === 0) return null;
  const drop =
    points.length < TRIM_FROM_POINTS
      ? 0
      : Math.floor(points.length * TRIM_FRACTION);
  const rangeOf = (read: (point: MapPoint) => number) => {
    const sorted = points.map(read).sort((a, b) => a - b);
    return [sorted[drop], sorted[sorted.length - 1 - drop]] as const;
  };
  const [west, east] = rangeOf((point) => point.longitude);
  const [south, north] = rangeOf((point) => point.latitude);
  return [west, south, east, north];
}
