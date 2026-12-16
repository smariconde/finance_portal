import { describe, expect, it } from "vitest";

import {
  locationTierCuts,
  locationTierOf,
  locationTierRank,
} from "./location-tier";

describe("location-tier-1.0.0", () => {
  it("corta en terciles de los puntos guardados", () => {
    // 1..31: terciles en 11 y 21.
    const cuts = locationTierCuts(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(cuts).toEqual({ status: "measured", mid: 11, high: 21, n: 31 });
    expect(locationTierOf(10.99, cuts)).toBe("low");
    expect(locationTierOf(11, cuts)).toBe("mid");
    expect(locationTierOf(21, cuts)).toBe("high");
  });

  it("sin valor o sin puntos suficientes no ubica: nunca el tercil de abajo", () => {
    const cuts = locationTierCuts(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(locationTierOf(null, cuts)).toBeNull();
    expect(locationTierOf(0, cuts)).toBeNull();
    const few = locationTierCuts([1, 2, 3, Number.NaN, -4]);
    expect(few).toEqual({ status: "insufficient", n: 3 });
    expect(locationTierOf(3, few)).toBeNull();
  });

  it("ordena de la mejor ubicación a la peor", () => {
    expect(locationTierRank("high")).toBeGreaterThan(locationTierRank("low")!);
    expect(locationTierRank(null)).toBeNull();
  });
});
