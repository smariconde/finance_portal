import { describe, expect, it } from "vitest";

import { barrioNeighbors } from "./barrio-adjacency";
import type { BarrioProperties } from "./cordoba-barrios";
import {
  boundingBoxOf,
  type LayerFeature,
  type MultiPolygon,
} from "./geo-geometry";

/** Un cuadrado de ~111 m de lado en Córdoba, desde su esquina sudoeste. */
function square(
  key: string,
  lon: number,
  lat: number,
  side = 0.001,
): LayerFeature<BarrioProperties> {
  const geometry: MultiPolygon = [
    [
      [
        [lon, lat],
        [lon + side, lat],
        [lon + side, lat + side],
        [lon, lat + side],
        [lon, lat],
      ],
    ],
  ];
  return {
    key,
    box: boundingBoxOf(geometry),
    geometry,
    properties: {
      name: key.toUpperCase(),
      barrioKey: key,
      official: true,
      legalBasis: null,
    },
  };
}

describe("barrio-adjacency-1.0.0", () => {
  it("une los que se tocan o quedan a una calle, y no los lejanos", () => {
    const neighbors = barrioNeighbors([
      square("a", -64.2, -31.4),
      // Pegado al este de «a».
      square("b", -64.199, -31.4),
      // A ~20 m al norte de «a»: una calle de por medio.
      square("c", -64.2, -31.39882),
      // A ~1 km: no es vecino.
      square("d", -64.19, -31.4),
    ]);
    expect(Object.fromEntries(neighbors)).toEqual({
      a: ["b", "c"],
      b: ["a", "c"],
      c: ["a", "b"],
    });
  });

  it("dos polígonos del mismo barrio no son vecinos de sí mismo", () => {
    const neighbors = barrioNeighbors([
      square("a", -64.2, -31.4),
      { ...square("a", -64.199, -31.4), key: "a-2" },
    ]);
    expect(neighbors.size).toBe(0);
  });
});
