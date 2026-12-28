import type { AvmUnit, BarrioNeighbors } from "../domain/avm-comparable";
import {
  BARRIO_PRICES_VERSION,
  barrioLandValuesOf,
  barrioPricesOf,
  type BarrioPrices,
} from "../domain/barrio-prices";
import { simplifyMultiPolygon } from "../domain/geo-simplify";
import type { MultiPolygon } from "../domain/geo-geometry";
import { pointKey, type LocationReading } from "../domain/listing-location";
import { displayBarrioName } from "./barrio-neighbors";
import type { ListingValuationReading } from "./listing-valuation";
import type { LocationStore } from "./location-store";

/** Lo que se pide por la misma propiedad en cada barrio, de lo ya leído. */
export function readBarrioPrices(input: {
  readonly valuation: Pick<ListingValuationReading, "units" | "segments">;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly landValues: ReadonlyMap<string, number>;
  readonly neighbors: BarrioNeighbors;
}): BarrioPrices {
  const { valuation, locations, landValues, neighbors } = input;
  const units: AvmUnit[] = [...new Set(valuation.units.values())];
  const modelled = (type: "house" | "apartment") => {
    const segment = valuation.segments.get(type);
    return segment?.status === "published"
      ? {
          [type]: barrioPricesOf({
            type,
            units: units.filter((unit) => unit.propertyType === type),
            model: segment.model,
            neighbors,
          }),
        }
      : {};
  };
  // Un punto cuenta una vez aunque varios avisos lo repitan.
  const points = new Map<string, { barrio: string; value: number }>();
  for (const { point, barrio, barrioBasis } of locations.values()) {
    if (point === null || barrio === null || barrioBasis === "declared")
      continue;
    const key = pointKey(point);
    const value = landValues.get(key);
    if (value !== undefined)
      points.set(key, { barrio: barrio.barrioKey, value });
  }
  return {
    version: BARRIO_PRICES_VERSION,
    byType: {
      ...modelled("house"),
      ...modelled("apartment"),
      land: barrioLandValuesOf(points.values(), neighbors),
    },
  };
}

export type BarrioShape = {
  readonly barrioKey: string;
  readonly name: string;
  readonly geometry: MultiPolygon;
};

let cached: {
  readonly releaseId: string;
  readonly shapes: readonly BarrioShape[];
} | null = null;

/**
 * Los polígonos de la capa municipal, simplificados a unos 9 metros para
 * dibujarlos: 1,5 MB quedan en unos 150 KB. Se calculan una vez por release.
 */
export async function loadBarrioShapes(
  store: Pick<LocationStore, "readLayer" | "readLayerHead">,
): Promise<readonly BarrioShape[]> {
  const head = await store.readLayerHead("cordoba.barrios");
  if (head.release === null) return [];
  if (cached?.releaseId === head.release.releaseId) return cached.shapes;
  const { release } = await store.readLayer("cordoba.barrios");
  if (release === null) return [];
  const shapes = release.features.flatMap(({ geometry, properties }) => {
    const simple = simplifyMultiPolygon(geometry);
    return simple.length === 0
      ? []
      : [
          {
            barrioKey: properties.barrioKey,
            name: displayBarrioName(properties.name),
            geometry: simple,
          },
        ];
  });
  cached = { releaseId: release.releaseId, shapes };
  return shapes;
}
