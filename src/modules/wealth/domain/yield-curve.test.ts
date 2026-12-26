import { describe, expect, it } from "vitest";

import { yieldCurve } from "./yield-curve";

const issues = (rows: readonly (readonly [number, number])[]) =>
  rows.map(([duration, tir]) => ({ duration, tir }));
const rising = [0.3, 0.6, 1, 1.5, 2, 3, 4, 5, 6].map(
  (duration) => [duration, 6 + Math.log(duration)] as const,
);

describe("yield curve", () => {
  it("follows the issues and never leaves their terms", () => {
    const curve = yieldCurve(issues(rising))!;
    expect(curve.at(2)).toBeCloseTo(6 + Math.log(2), 1);
    expect(curve.points[0]!.duration).toBeCloseTo(0.3, 10);
    expect(curve.points.at(-1)!.duration).toBeCloseTo(6, 10);
  });

  it("is barely moved by one issue far from the rest", () => {
    const clean = yieldCurve(issues(rising))!;
    const odd = yieldCurve(issues([...rising, [2.5, 12]]))!;
    expect(Math.abs(odd.at(2.5) - clean.at(2.5))).toBeLessThan(0.7);
  });

  it("follows a hump", () => {
    const curve = yieldCurve(
      issues([
        [0.8, 3],
        [1.1, 9],
        [1.4, 13],
        [1.8, 16],
        [2.2, 17],
        [2.7, 16],
        [3.5, 14],
        [4.4, 13],
        [4.8, 12.5],
      ]),
    )!;
    expect(curve.at(2.2)).toBeGreaterThan(curve.at(1));
    expect(curve.at(2.2)).toBeGreaterThan(curve.at(4.8));
  });

  it("is null when it says no more than a flat line, or has too few issues", () => {
    expect(
      yieldCurve(
        issues([
          [1, 7],
          [1.5, 7.8],
          [2, 6.4],
          [2.6, 7.1],
          [3.3, 6.1],
          [4, 7.9],
          [5, 6.9],
          [6, 7.1],
        ]),
      ),
    ).toBeNull();
    expect(yieldCurve(issues(rising.slice(0, 4)))).toBeNull();
    expect(yieldCurve(issues(rising.map(([, tir]) => [2, tir])))).toBeNull();
    expect(yieldCurve(issues(rising.map(([d]) => [d, 7])))).toBeNull();
  });
});
