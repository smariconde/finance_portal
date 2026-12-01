import type { BarrioNeighbors } from "./avm-comparable";
import type { BarrioProperties } from "./cordoba-barrios";
import {
  distanceToMultiPolygonMeters,
  type BoundingBox,
  type LayerFeature,
} from "./geo-geometry";

/**
 * Qué barrios se tocan (`barrio-adjacency-1.0.0`, `F13-14`): dos barrios son
 * vecinos cuando algún vértice del borde de uno queda a 30 m o menos del otro.
 * La capa municipal no comparte bordes exactos (dos polígonos vecinos dejan
 * calles y huecos de unos metros), así que el contacto se mide con tolerancia.
 * Se muestrean hasta 60 vértices por anillo exterior, lo que basta a esta
 * escala; sobre los 485 polígonos de la capa de 2023 da 446 de 452 barrios con
 * vecinos, mediana 5, en unos 200 ms. Es simétrica y determinista.
 */
export const BARRIO_ADJACENCY_VERSION = "barrio-adjacency-1.0.0";

export const ADJACENCY_TOLERANCE_M = 30;
const MAX_SAMPLES_PER_RING = 60;
/** ~45 m en grados a la latitud de Córdoba: el margen de las cajas. */
const BOX_PAD_DEGREES = 0.0004;

function boxesNear(a: BoundingBox, b: BoundingBox): boolean {
  return !(
    a.maxLon + BOX_PAD_DEGREES < b.minLon ||
    b.maxLon + BOX_PAD_DEGREES < a.minLon ||
    a.maxLat + BOX_PAD_DEGREES < b.minLat ||
    b.maxLat + BOX_PAD_DEGREES < a.minLat
  );
}

function touches(
  from: LayerFeature<BarrioProperties>,
  to: LayerFeature<BarrioProperties>,
): boolean {
  for (const polygon of from.geometry) {
    const ring = polygon[0];
    const step = Math.max(1, Math.floor(ring.length / MAX_SAMPLES_PER_RING));
    for (let index = 0; index < ring.length; index += step) {
      const [longitude, latitude] = ring[index];
      if (
        distanceToMultiPolygonMeters(to.geometry, { longitude, latitude }) <=
        ADJACENCY_TOLERANCE_M
      )
        return true;
    }
  }
  return false;
}

export function barrioNeighbors(
  features: readonly LayerFeature<BarrioProperties>[],
): BarrioNeighbors {
  const sets = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    const set = sets.get(a) ?? new Set<string>();
    set.add(b);
    sets.set(a, set);
  };
  for (let i = 0; i < features.length; i += 1) {
    for (let j = i + 1; j < features.length; j += 1) {
      const a = features[i];
      const b = features[j];
      const keyA = a.properties.barrioKey;
      const keyB = b.properties.barrioKey;
      if (keyA === keyB || !boxesNear(a.box, b.box)) continue;
      // Muestreado en un sentido, un vértice puede no caer cerca; se prueban los dos.
      if (!touches(a, b) && !touches(b, a)) continue;
      add(keyA, keyB);
      add(keyB, keyA);
    }
  }
  return new Map(
    [...sets]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, set]) => [key, [...set].sort()]),
  );
}
