import type { LonLat, MultiPolygon, Ring } from "./geo-geometry";

/**
 * Menos vértices para dibujar (`geo-simplify-1.0.0`, Douglas-Peucker en
 * grados). Es sólo para el mapa: dónde cae un punto se decide siempre con el
 * polígono entero (`point-in-polygon-1.0.0`).
 */
export const GEO_SIMPLIFY_VERSION = "geo-simplify-1.0.0";

/** ~9 metros. */
export const SIMPLIFY_TOLERANCE_DEGREES = 0.00008;

function keepBetween(
  ring: Ring,
  from: number,
  to: number,
  tolerance: number,
  keep: Set<number>,
): void {
  const [x1, y1] = ring[from];
  const [x2, y2] = ring[to];
  const length = Math.hypot(x2 - x1, y2 - y1);
  let far = -1;
  let distance = tolerance;
  for (let index = from + 1; index < to; index += 1) {
    const [x, y] = ring[index];
    const own =
      length === 0
        ? Math.hypot(x - x1, y - y1)
        : Math.abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / length;
    if (own > distance) {
      distance = own;
      far = index;
    }
  }
  if (far < 0) return;
  keep.add(far);
  keepBetween(ring, from, far, tolerance, keep);
  keepBetween(ring, far, to, tolerance, keep);
}

const rounded = ([lon, lat]: LonLat): LonLat => [
  Math.round(lon * 1e5) / 1e5,
  Math.round(lat * 1e5) / 1e5,
];

function simplifyRing(ring: Ring, tolerance: number): Ring | null {
  // Un anillo cerrado empieza y termina igual: se parte al medio.
  const last = ring.length - 1;
  const middle = Math.floor(last / 2);
  const keep = new Set([0, middle, last]);
  keepBetween(ring, 0, middle, tolerance, keep);
  keepBetween(ring, middle, last, tolerance, keep);
  if (keep.size < 4) return null;
  return [...keep].sort((a, b) => a - b).map((index) => rounded(ring[index]));
}

/** Un anillo que se queda sin forma no se dibuja; su polígono tampoco. */
export function simplifyMultiPolygon(
  geometry: MultiPolygon,
  tolerance = SIMPLIFY_TOLERANCE_DEGREES,
): MultiPolygon {
  return geometry.flatMap(([outer, ...holes]) => {
    const ring = simplifyRing(outer, tolerance);
    if (ring === null) return [];
    return [
      [
        ring,
        ...holes
          .map((hole) => simplifyRing(hole, tolerance))
          .filter((hole): hole is Ring => hole !== null),
      ],
    ];
  });
}
