import { describe, expect, it } from "vitest";

import { multiPolygonContains, type MultiPolygon } from "./geo-geometry";
import { labelPointOf } from "./label-point";

const box = (x: number, y: number, w: number, h: number) =>
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
    [x, y],
  ] as const;

describe("labelPointOf", () => {
  it("escribe en el centro de un rectángulo", () => {
    expect(labelPointOf([[box(0, 0, 4, 2)]])).toEqual({
      point: [2, 1],
      width: 4,
    });
  });

  it("queda adentro de un barrio en L, donde el centro de la caja no está", () => {
    const shape: MultiPolygon = [
      [
        [
          [0, 0],
          [10, 0],
          [10, 3],
          [2, 3],
          [2, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    ];
    const label = labelPointOf(shape)!;
    const [longitude, latitude] = label.point;
    expect(multiPolygonContains(shape, { longitude, latitude })).toBe(true);
    expect(label.width).toBe(10);
  });

  it("esquiva un hueco y elige la parte más ancha", () => {
    const shape: MultiPolygon = [
      [box(0, 0, 10, 10), box(4, 1, 2, 8)],
      [box(20, 0, 6, 2)],
    ];
    expect(labelPointOf(shape)).toEqual({ point: [23, 1], width: 6 });
  });

  it("sin superficie no hay dónde escribir", () => {
    expect(labelPointOf([])).toBeNull();
  });
});
