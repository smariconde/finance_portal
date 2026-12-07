import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import {
  defaultScope,
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
} from "./deal-cases";
import type { PurchasedObject } from "./purchased-object";

const WHOLE_PARCEL: PurchasedObject = {
  kind: "whole_parcel",
  basis: "listing_type",
  parcel: null,
};

const ENVELOPE: BuildableEnvelope = {
  status: "computed",
  areaBasis: "parcel",
  landAreaM2: "300.00",
  footprintMaxM2: "210.00",
  fot: "2",
  fotMaxM2: "600.00",
  floors: 5,
  floorsBasis: "published",
  heightBoundM2: "1050.00",
  buildableM2: "600.00",
  binding: "fot",
  sensitivity: [
    { fot: "1.7", buildableM2: "510.00" },
    { fot: "2", buildableM2: "600.00" },
    { fot: "2.3", buildableM2: "690.00" },
  ],
};

function context(overrides: Partial<DealContext> = {}): DealContext {
  return {
    listingKey: "remax-ar.a",
    propertyType: "house",
    purchasedObject: WHOLE_PARCEL,
    condition: "to_renovate",
    priceUsd: 100_000,
    coveredAreaM2: 100,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1500,
    },
    finished: { p50: 160_000, p75: 180_000, areaM2: 200 },
    newApartmentPerM2: { p25: 1_400, p50: 1_600, p75: 1_800 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: { medianUsdPerM2: 150, n: 4, scope: "barrio" },
    located: true,
    ...overrides,
  };
}

// Factores de transacción: compra 1 + 3,5 % + 3,5 % = 1,07; venta 1 − 1,75 % − 3,5 % = 0,9475.
describe("deal-livein-1.0.0", () => {
  it("compra más obra contra la misma casa terminada, por alcance", () => {
    const result = liveInCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.purchaseUsd).toBe(107_000);
    expect(result.defaultScope).toBe("systems");
    // Reciclaje: 100 m² × 700 × 0,75 = 52.500; terminada al p75: 180.000 × 0,95 × 1,07 = 182.970.
    expect(result.scopes.find((s) => s.scope === "systems")).toEqual({
      scope: "systems",
      remodelUsd: 52_500,
      ownCostUsd: 159_500,
      alternativeUsd: 182_970,
      differenceUsd: -23_470,
    });
    expect(result.scopes.map((s) => s.remodelUsd)).toEqual([
      31_500, 52_500, 70_000,
    ]);
    expect(result.rentMonths).toBeNull();
    expect(result.rentGap).toBe("rent_band_unavailable");
    // Al p50: 159.500 − 160.000 × 0,95 × 1,07 = −3.140.
    expect(result.differenceAtP50Usd).toBe(-3_140);
    // Obra +25 %, descuento 0: 107.000 + 65.625 − 192.600 = −19.975.
    expect(result.sensitivity[2].cells[0]).toEqual({
      discount: 0,
      differenceUsd: -19_975,
    });
    expect(result.inputHash).toMatch(/^[0-9a-f]{64}$/u);
  });

  it("nombra todo lo que falta y nunca calcula con cero", () => {
    expect(
      liveInCase(
        context({
          priceUsd: null,
          coveredAreaM2: null,
          icc: null,
          finished: null,
        }),
      ),
    ).toEqual({
      status: "unavailable",
      gaps: [
        "no_price",
        "no_covered_area",
        "fx_unavailable",
        "finished_band_unavailable",
      ],
    });
    expect(liveInCase(context({ coveredAreaM2: 0 }))).toEqual({
      status: "unavailable",
      gaps: ["no_covered_area"],
    });
    expect(liveInCase(context({ propertyType: "land" }))).toEqual({
      status: "unavailable",
      gaps: ["not_applicable"],
    });
  });

  it("el estado elige el alcance sugerido y lo desconocido se dice", () => {
    expect(defaultScope("good")).toBe("finishes");
    expect(defaultScope("new")).toBe("finishes");
    expect(defaultScope("to_renovate")).toBe("systems");
    expect(defaultScope("unknown")).toBe("systems");
    const result = liveInCase(context({ condition: "unknown" }));
    expect(result.status === "computed" && result.conditionKnown).toBe(false);
  });

  it("el mismo contexto da el mismo hash y otro precio otro", () => {
    const a = liveInCase(context());
    const b = liveInCase(context());
    const c = liveInCase(context({ priceUsd: 100_001 }));
    if (
      a.status !== "computed" ||
      b.status !== "computed" ||
      c.status !== "computed"
    )
      throw new Error("computed");
    expect(a.inputHash).toBe(b.inputHash);
    expect(a.inputHash).not.toBe(c.inputHash);
  });
});

describe("deal-flip-1.0.0", () => {
  it("ganancia, margen anual y equilibrio", () => {
    const result = flipCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    // Terminada al p75: 180.000 × 0,95 × 0,9475 = 162.022,5; costo 159.500.
    expect(result.finishedUsd).toBe(180_000);
    expect(result.netSaleUsd).toBe(162_023);
    expect(result.totalCostUsd).toBe(159_500);
    expect(result.profitUsd).toBe(2_523);
    expect(result.margin).toBeCloseTo(2_522.5 / 159_500, 12);
    expect(result.annualMargin).toBeCloseTo(
      (1 + 2_522.5 / 159_500) ** 2 - 1,
      12,
    );
    // Al p50 pierde: 160.000 × 0,95 × 0,9475 − 159.500 = −15.480.
    expect(result.profitAtP50Usd).toBe(-15_480);
    // Equilibrio 159.500 / (0,95 × 0,9475) = 177.198, por 200 m² = 886.
    expect(result.breakEvenUsd).toBe(177_198);
    expect(result.breakEvenUsdPerM2).toBe(886);
    expect(
      result.sensitivity.map((row) => row.cells.map((cell) => cell.months)),
    ).toEqual([
      [3, 6, 9],
      [3, 6, 9],
      [3, 6, 9],
    ]);
  });

  it("un margen de −100 % o menos no se anualiza", () => {
    const result = flipCase(
      context({ finished: { p50: 0, p75: 0, areaM2: 200 } }),
    );
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.margin).toBe(-1);
    expect(result.annualMargin).toBeNull();
  });
});

describe("deal-develop-1.0.0", () => {
  it("residual, oferta máxima e incidencia desde la envolvente", () => {
    const result = developCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    // Ventas 600 × 0,8 × 1.600 × 0,95 × 0,9475 = 691.296; obra 600 × 700 × 1,4 = 588.000
    // y 15 % de costos blandos = 88.200; demolición 100 × 30 = 3.000;
    // residual (691.296 − 676.200 − 3.000) / 1,2 = 10.080.
    expect(result.netSalesUsd).toBe(691_296);
    expect(result.constructionUsd).toBe(588_000);
    expect(result.softCostsUsd).toBe(88_200);
    expect(result.demolitionUsd).toBe(3_000);
    expect(result.residualUsd).toBe(10_080);
    expect(result.maxOfferUsd).toBe(9_421);
    expect(result.incidenceUsdPerM2).toBe(167);
    expect(result.sellableM2).toBe(480);
    expect(result.sensitivity.map((row) => row.fot)).toEqual([
      "1.7",
      "2",
      "2.3",
    ]);
    expect(result.sensitivity[1].cells[1].residualUsd).toBe(10_080);
  });

  it("un terreno no demuele y el residual negativo queda negativo", () => {
    const land = developCase(
      context({ propertyType: "land", coveredAreaM2: null }),
    );
    if (land.status !== "computed") throw new Error(land.status);
    expect(land.demolitionUsd).toBe(0);
    const poor = developCase(
      context({ newApartmentPerM2: { p25: 500, p50: 600, p75: 700 } }),
    );
    if (poor.status !== "computed") throw new Error(poor.status);
    expect(poor.residualUsd).toBeLessThan(0);
  });

  it("sin departamentos en venta en la zona no supone que se venden (1.2.0)", () => {
    expect(developCase(context({ apartmentPeers: 2 }))).toEqual({
      status: "unavailable",
      gaps: ["no_apartment_market"],
    });
    expect(developCase(context({ apartmentPeers: 3 })).status).toBe("computed");
    // Sin barrio no se cuenta: decide la banda del departamento, como antes.
    expect(developCase(context({ apartmentPeers: null })).status).toBe(
      "computed",
    );
  });

  it("sin superficie construible la incidencia es null, nunca cero (1.2.0)", () => {
    const none = {
      ...ENVELOPE,
      buildableM2: "0",
      sensitivity: [{ fot: "2", buildableM2: "0" }],
    };
    const result = developCase(context({ envelope: none }));
    if (result.status !== "computed") throw new Error(result.status);
    expect(result.incidenceUsdPerM2).toBeNull();
  });

  it("el tope de unidades de la zona recorta los metros (1.4.0)", () => {
    const limited = (maxUnits: number) =>
      developCase(
        context({
          unitLimit: {
            status: "capped",
            maxUnits,
            m2PerUnit: 100,
            sewerMayRaise: false,
          },
        }),
      );
    const free = developCase(context());
    const three = limited(3);
    const twenty = limited(20);
    if (
      free.status !== "computed" ||
      three.status !== "computed" ||
      twenty.status !== "computed"
    )
      throw new Error("sin caso");
    // Tres departamentos de 60 m² vendibles al 80 %: 225 m² de los 600.
    expect(three).toMatchObject({
      buildableM2: 225,
      sellableM2: 180,
      cappedAtUnits: 3,
      // La incidencia sigue sobre la envolvente, como la mediana del barrio.
      incidenceUsdPerM2: free.incidenceUsdPerM2,
    });
    expect(three.sensitivity.map((row) => row.buildableM2)).toEqual([
      225, 225, 225,
    ]);
    expect(twenty).toMatchObject({ buildableM2: 600, cappedAtUnits: null });
    expect(
      developCase(context({ unitLimit: { status: "no_housing" } })),
    ).toEqual({ status: "unavailable", gaps: ["housing_not_admitted"] });
  });

  it("un lote de más de 2.500 m² es un loteo y se nombra", () => {
    const big = { ...ENVELOPE, landAreaM2: "2500.01" };
    expect(developCase(context({ envelope: big }))).toEqual({
      status: "unavailable",
      gaps: ["lot_too_large"],
    });
    const edge = { ...ENVELOPE, landAreaM2: "2500.00" };
    expect(developCase(context({ envelope: edge })).status).toBe("computed");
  });

  it("una unidad en propiedad horizontal no se desarrolla y se nombra", () => {
    const unit: PurchasedObject = {
      kind: "horizontal_property_unit",
      basis: "listing_type",
      parcel: null,
    };
    expect(
      developCase(context({ propertyType: "ph", purchasedObject: unit })),
    ).toEqual({ status: "unavailable", gaps: ["horizontal_property_unit"] });
    // Vivir sí aplica a la unidad, y qué se compra no mueve su hash.
    const asUnit = liveInCase(context({ purchasedObject: unit }));
    const asParcel = liveInCase(context());
    if (asUnit.status !== "computed" || asParcel.status !== "computed")
      throw new Error("vivir no se calculó");
    expect(asUnit.inputHash).toBe(asParcel.inputHash);
  });

  it("sin lote propio, sin zonificación o sin banda nueva se nombra", () => {
    expect(developCase(context({ propertyType: "apartment" }))).toEqual({
      status: "unavailable",
      gaps: ["no_own_lot"],
    });
    expect(developCase(context({ envelope: null, located: false }))).toEqual({
      status: "unavailable",
      gaps: ["no_location"],
    });
    expect(
      developCase(
        context({
          envelope: { status: "unavailable", reason: "zoning_unknown" },
          newApartmentPerM2: null,
        }),
      ),
    ).toEqual({
      status: "unavailable",
      gaps: ["new_band_unavailable", "zoning_unknown"],
    });
  });
});

describe("precio de compra máximo de cada caso (F13-09)", () => {
  it("vivir: el precio con el que comprar y remodelar sale igual que terminada", () => {
    const result = liveInCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    // (182.970 − 52.500) / 1,07 = 121.934,58.
    expect(result.maxPurchaseUsd).toBe(121_935);
  });

  it("flip: el precio que deja ganancia cero", () => {
    const result = flipCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    // Venta neta 180.000 × 0,95 × 0,9475 = 162.022,5; (162.022,5 − 52.500) / 1,07.
    expect(result.maxPurchaseUsd).toBe(102_357);
  });
});

describe("alcance desde la visita (`visit-remodel-scope-1.0.0`)", () => {
  const visitScope = {
    version: "visit-remodel-scope-1.0.0",
    scope: "full",
    basis: "visit_rule",
    visitedOn: "2026-11-30",
    reasons: ["humidity_severe"],
  } as const;

  it("vivir y remodelar usan el alcance de la visita y lo nombran", () => {
    const live = liveInCase(context({ condition: "good", visitScope }));
    const flip = flipCase(context({ condition: "good", visitScope }));
    if (live.status !== "computed" || flip.status !== "computed")
      throw new Error("unavailable");
    expect(live.defaultScope).toBe("full");
    expect(live.scopeBasis).toBe("visit_rule");
    expect(flip.scope).toBe("full");
    expect(flip.remodelUsd).toBe(70_000);
  });

  it("sin visita el hash no se mueve y la base es el estado publicado", () => {
    const without = liveInCase(context());
    const withField = liveInCase(context({ visitScope }));
    if (without.status !== "computed" || withField.status !== "computed")
      throw new Error("unavailable");
    expect(without.scopeBasis).toBe("published_condition");
    expect(without.inputHash).not.toBe(withField.inputHash);
    const again = liveInCase(context());
    if (again.status !== "computed") throw new Error("unavailable");
    expect(again.inputHash).toBe(without.inputHash);
  });
});
