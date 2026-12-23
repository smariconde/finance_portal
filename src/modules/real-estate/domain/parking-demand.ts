import { z } from "zod";

import {
  haversineMeters,
  type GeoPoint,
  type LayerFeature,
  type MultiPolygon,
} from "./geo-geometry";

/**
 * Cuánta gente puede necesitar una cochera cerca de un punto
 * (`parking-demand-1.0.0`, `F15-07`): las unidades en **edificios** de propiedad
 * horizontal a `radiusM` metros, del parcelario de IDECOR.
 *
 * - **Edificio** es una parcela en PH con ocho cuentas o más y hasta 100 m² de
 *   tierra por cuenta. Sin lo primero entran dúplex, que tienen su cochera; sin
 *   lo segundo, barrios cerrados, que también son una PH.
 * - Una cuenta es una unidad: un departamento, y a veces una cochera o un local
 *   del mismo edificio. Mide densidad, no hogares.
 * - **Hay demanda** desde 300 unidades. Medido el 2026-12-22 en Production: tres
 *   de cada cuatro cocheras en venta tienen 582 o más a 300 m; la mitad de los
 *   lotes donde entra una playa tiene ocho o menos.
 * - En **tres edificios** al menos: un complejo de 867 unidades en una sola
 *   parcela trae su estacionamiento adentro y no hace una zona de edificios.
 *
 * Reemplaza a las tres cocheras en venta cerca (`F13-24`), que medían oferta por
 * barrio y dejaban pasar terrenos sin un edificio a la vista. Hospitales,
 * facultades y playas de OpenStreetMap se midieron y no entran: sumaban dos
 * lotes y ningún negocio.
 */
export const PARKING_DEMAND_VERSION = "parking-demand-1.0.0";

export const PARKING_DEMAND = {
  radiusM: 300,
  minUnits: 300,
  minBuildings: 3,
  minUnitsPerBuilding: 8,
  maxLandPerUnitM2: 100,
} as const;

/** La capa derivada del parcelario: edificios por celda, no parcelas. */
export const APARTMENTS_LAYER_ID = "idecor.edificios-ph";

export type ApartmentBuilding = GeoPoint & { readonly units: number };

/** Una celda de la grilla con sus edificios: `[latitud, longitud, unidades]`. */
export type ApartmentCellProperties = {
  readonly buildings: readonly (readonly [number, number, number])[];
};

export const apartmentCellSchema: z.ZodType<ApartmentCellProperties> =
  z.strictObject({
    buildings: z
      .array(
        z.tuple([
          z.number().min(-90).max(90),
          z.number().min(-180).max(180),
          z.number().int().min(PARKING_DEMAND.minUnitsPerBuilding),
        ]),
      )
      .min(1),
  });

/** ~1,1 km de lado: unas cien celdas para toda la ciudad. */
const CELL_DEGREES = 0.01;

/**
 * Los edificios agrupados en celdas. La capa guarda una fila por celda y no una
 * por edificio: son 4.700 y se leen enteros en cada evaluación (ADR 0090).
 */
export function apartmentCells(
  buildings: readonly ApartmentBuilding[],
): readonly {
  readonly key: string;
  readonly geometry: MultiPolygon;
  readonly properties: ApartmentCellProperties;
}[] {
  const cells = new Map<
    string,
    { row: number; column: number; buildings: [number, number, number][] }
  >();
  for (const { latitude, longitude, units } of buildings) {
    const row = Math.floor(latitude / CELL_DEGREES);
    const column = Math.floor(longitude / CELL_DEGREES);
    const key = `${row}:${column}`;
    const cell = cells.get(key) ?? { row, column, buildings: [] };
    cell.buildings.push([latitude, longitude, units]);
    cells.set(key, cell);
  }
  const degrees = (index: number) => Number((index * CELL_DEGREES).toFixed(2));
  return [...cells]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, cell]) => {
      const south = degrees(cell.row);
      const north = degrees(cell.row + 1);
      const west = degrees(cell.column);
      const east = degrees(cell.column + 1);
      return {
        key,
        geometry: [
          [
            [
              [west, south],
              [east, south],
              [east, north],
              [west, north],
              [west, south],
            ],
          ],
        ],
        properties: {
          buildings: cell.buildings.sort(
            (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2],
          ),
        },
      };
    });
}

export type ParkingDemand = {
  /** Unidades en edificios a `PARKING_DEMAND.radiusM` metros. */
  readonly units: number;
  readonly buildings: number;
};

/** La demanda alrededor de un punto. */
export function parkingDemandAt(
  cells: readonly LayerFeature<ApartmentCellProperties>[],
  point: GeoPoint,
): ParkingDemand {
  // Una caja holgada para no recorrer la ciudad: 0,004° son ~380 m de longitud
  // y ~440 de latitud en Córdoba.
  const margin = 0.004;
  let units = 0;
  let buildings = 0;
  for (const { box, properties } of cells) {
    if (
      point.longitude < box.minLon - margin ||
      point.longitude > box.maxLon + margin ||
      point.latitude < box.minLat - margin ||
      point.latitude > box.maxLat + margin
    )
      continue;
    for (const [latitude, longitude, count] of properties.buildings)
      if (
        haversineMeters(point, { latitude, longitude }) <=
        PARKING_DEMAND.radiusM
      ) {
        units += count;
        buildings += 1;
      }
  }
  return { units, buildings };
}

export const hasParkingDemand = (demand: ParkingDemand): boolean =>
  demand.units >= PARKING_DEMAND.minUnits &&
  demand.buildings >= PARKING_DEMAND.minBuildings;
