import { boundingBoxOf, type LonLat, type MultiPolygon } from "./geo-geometry";

/** Alturas a las que se mide el ancho, como fracción del alto del polígono. */
const SCANLINES = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74] as const;

/**
 * Dónde escribir el nombre de un barrio (`label-point-1.0.0`): el medio del
 * tramo interior más ancho entre siete cortes horizontales. Un nombre es una
 * línea, así que importa el ancho; el centroide de un barrio en forma de L
 * puede caer afuera. `width` es ese ancho, en grados: decide qué nombre queda
 * cuando dos no entran.
 */
export function labelPointOf(
  geometry: MultiPolygon,
): { readonly point: LonLat; readonly width: number } | null {
  let best: { point: LonLat; width: number } | null = null;
  for (const polygon of geometry) {
    const { minLat, maxLat } = boundingBoxOf([polygon]);
    for (const fraction of SCANLINES) {
      const lat = minLat + (maxLat - minLat) * fraction;
      const crossings: number[] = [];
      for (const ring of polygon)
        for (let i = 0; i + 1 < ring.length; i += 1) {
          const [x1, y1] = ring[i];
          const [x2, y2] = ring[i + 1];
          if (y1 > lat !== y2 > lat)
            crossings.push(x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1));
        }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const width = crossings[i + 1] - crossings[i];
        if (best === null || width > best.width)
          best = { point: [crossings[i] + width / 2, lat], width };
      }
    }
  }
  return best;
}
