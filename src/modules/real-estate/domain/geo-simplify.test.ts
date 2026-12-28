import { describe, expect, it } from "vitest";

import { multiPolygonSchema, type LonLat } from "./geo-geometry";
import { simplifyMultiPolygon } from "./geo-simplify";

describe("geo-simplify-1.0.0", () => {
  it("saca los vértices que no cambian la forma y deja el anillo cerrado", () => {
    const side = (a: LonLat, b: LonLat): LonLat[] =>
      Array.from({ length: 20 }, (_, i) => [
        a[0] + ((b[0] - a[0]) * i) / 20,
        a[1] + ((b[1] - a[1]) * i) / 20,
      ]);
    const corners: LonLat[] = [
      [-64.2, -31.4],
      [-64.1, -31.4],
      [-64.1, -31.3],
      [-64.2, -31.3],
    ];
    const ring = [
      ...corners.flatMap((corner, i) => side(corner, corners[(i + 1) % 4])),
      corners[0],
    ];
    const simple = simplifyMultiPolygon([[ring]]);
    expect(simple).toEqual([[[...corners, corners[0]]]]);
    expect(multiPolygonSchema.safeParse(simple).success).toBe(true);
  });

  it("lo que mide menos que la tolerancia no se dibuja", () => {
    expect(
      simplifyMultiPolygon([
        [
          [
            [0, 0],
            [1e-5, 0],
            [1e-5, 1e-5],
            [0, 0],
          ],
        ],
      ]),
    ).toEqual([]);
  });
});
