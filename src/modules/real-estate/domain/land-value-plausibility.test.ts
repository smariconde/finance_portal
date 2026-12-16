import { describe, expect, it } from "vitest";

import {
  landValuePlausibility,
  lotAreaOf,
  marketLandRatio,
  type MarketLandRatio,
} from "./land-value-plausibility";

const land = (priceUsd: number, areaM2: number, landValue: number | null) => ({
  propertyType: "land" as const,
  priceUsd,
  areaM2,
  landAreaM2: null,
  landValue,
});

const MEASURED: MarketLandRatio = {
  status: "measured",
  usdPerVutArs: 0.001,
  n: 30,
};

describe("land-value-plausibility-1.0.0", () => {
  it("mide la mediana de los terrenos, y no decide con menos de 30", () => {
    // 31 terrenos de 100 m² a 100.000 $/m²: precio / (VUT × m²) = k / 10.000.
    const units = Array.from({ length: 31 }, (_, index) =>
      land((index + 1) * 1_000, 100, 100_000),
    );
    const ratio = marketLandRatio(units);
    expect(ratio).toEqual({ status: "measured", usdPerVutArs: 0.0016, n: 31 });
    expect(marketLandRatio(units.slice(0, 29))).toEqual({
      status: "insufficient",
      n: 29,
    });
  });

  it("deja afuera lo que no es terreno, sin índice o sin superficie", () => {
    const ratio = marketLandRatio([
      { ...land(1_000, 100, 100_000), propertyType: "house" as const },
      land(1_000, 100, null),
      land(1_000, 0, 100_000),
      land(1_000, 100, 0),
    ]);
    expect(ratio).toEqual({ status: "insufficient", n: 0 });
  });

  it("el lote de una casa es su terreno; el de un terreno, su superficie", () => {
    expect(
      lotAreaOf({ propertyType: "land", areaM2: 300, landAreaM2: null }),
    ).toBe(300);
    expect(
      lotAreaOf({ propertyType: "house", areaM2: 120, landAreaM2: 250 }),
    ).toBe(250);
    expect(
      lotAreaOf({ propertyType: "house", areaM2: 120, landAreaM2: null }),
    ).toBeNull();
  });

  it("marca debajo de un tercio de la tierra, y no en el borde", () => {
    // Tierra: 0,001 × 100.000 × 300 = 30.000 USD; un tercio, 10.000.
    const at = (priceUsd: number) =>
      landValuePlausibility({
        wholeParcel: true,
        priceUsd,
        lotAreaM2: 300,
        landValue: 100_000,
        market: MEASURED,
      });
    expect(at(9_999)).toMatchObject({
      status: "measured",
      landUsd: 30_000,
      belowLand: true,
    });
    expect(at(10_000)).toMatchObject({ status: "measured", belowLand: false });
    expect(at(60_000)).toMatchObject({ ratio: 2, belowLand: false });
  });

  it("dice por qué no mide, nunca un cero", () => {
    const base = {
      wholeParcel: true,
      priceUsd: 50_000,
      lotAreaM2: 300,
      landValue: 100_000,
      market: MEASURED,
    };
    const reason = (
      input: Partial<Omit<typeof base, "market">> & {
        market?: MarketLandRatio;
      },
    ) => {
      const result = landValuePlausibility({ ...base, ...input });
      return result.status === "not_measured" ? result.reason : null;
    };
    expect(reason({ wholeParcel: false })).toBe("not_whole_parcel");
    expect(reason({ priceUsd: null as unknown as number })).toBe("no_price");
    expect(reason({ priceUsd: 0 })).toBe("no_price");
    expect(reason({ lotAreaM2: null as unknown as number })).toBe(
      "no_lot_area",
    );
    expect(reason({ landValue: null as unknown as number })).toBe(
      "no_land_value",
    );
    expect(reason({ landValue: -1 })).toBe("no_land_value");
    expect(reason({ market: { status: "insufficient", n: 3 } })).toBe(
      "no_market_ratio",
    );
  });
});
