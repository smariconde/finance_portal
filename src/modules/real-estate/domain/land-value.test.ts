import { describe, expect, it } from "vitest";

import { landValueIndex, landValueIndexes } from "./land-value";

const parcel = (nomenclature: string, arsPerM2: number | null) => ({
  nomenclature,
  arsPerM2,
});

describe("land-value-index-1.0.0", () => {
  it("es la mediana de las parcelas con valor", () => {
    expect(
      landValueIndex([
        parcel("1101010101001001", 300),
        parcel("1101010101001002", 100),
        parcel("1101010101001003", 200),
      ]),
    ).toEqual({ status: "measured", arsPerM2: 200, n: 3 });
    expect(
      landValueIndex([
        parcel("1101010101001001", 100),
        parcel("1101010101001002", 300),
      ]),
    ).toEqual({ status: "measured", arsPerM2: 200, n: 2 });
  });

  it("una parcela sin valor no entra; nunca se lee como cero", () => {
    expect(
      landValueIndex([
        parcel("1101010101001001", null),
        parcel("1101010101001002", 500),
      ]),
    ).toEqual({ status: "measured", arsPerM2: 500, n: 1 });
  });

  it("sin parcelas o sin valores, nombra el motivo", () => {
    expect(landValueIndex([])).toEqual({
      status: "unavailable",
      reason: "no_parcels",
    });
    expect(landValueIndex([parcel("1101010101001001", null)])).toEqual({
      status: "unavailable",
      reason: "no_values",
    });
  });

  it("el mapa por punto sólo trae los medidos", () => {
    const indexes = landValueIndexes(
      new Map([
        ["-31.4000000,-64.1800000", [parcel("1101010101001001", 250)]],
        ["-31.5000000,-64.1800000", [parcel("1101010101001002", null)]],
      ]),
    );
    expect([...indexes]).toEqual([["-31.4000000,-64.1800000", 250]]);
  });
});
