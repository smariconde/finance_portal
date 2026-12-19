import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import { flipCase, type DealContext } from "./deal-cases";
import { expandCase, expandPlan } from "./deal-expand";
import { dealCases } from "./deal-cases.fixture";
import { dealStress } from "./deal-stress";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

type Computed = Extract<BuildableEnvelope, { status: "computed" }>;

const ENVELOPE: Computed = {
  status: "computed",
  areaBasis: "parcel",
  landAreaM2: "400.00",
  footprintMaxM2: "280.00",
  fot: "1.5",
  fotMaxM2: "600.00",
  floors: 3,
  floorsBasis: "published",
  heightBoundM2: "840.00",
  buildableM2: "600.00",
  binding: "fot",
  sensitivity: [],
};

function context(overrides: Partial<DealContext> = {}): DealContext {
  return {
    listingKey: "remax-ar.a",
    parameters: DEFAULT_DEAL_PARAMETERS,
    propertyType: "house",
    purchasedObject: {
      kind: "whole_parcel",
      basis: "listing_type",
      parcel: null,
    },
    condition: "good",
    priceUsd: 100_000,
    coveredAreaM2: 150,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1500,
    },
    band: { p25: 100_000, p50: 120_000, p75: 140_000, areaM2: 150 },
    newApartmentPerM2: { p25: 2_000, p50: 2_500, p75: 3_000 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: null,
    located: true,
    ...overrides,
  };
}

const gapsOf = (ctx: DealContext) => {
  const result = expandCase(ctx);
  return result.status === "unavailable" ? result.gaps : null;
};
const envelope = (overrides: Partial<Computed>): Computed => ({
  ...ENVELOPE,
  ...overrides,
});

describe("el lugar en el patio", () => {
  it("planta baja y un piso aunque la zona admita más", () => {
    // Libre 280 − 150 = 130 m²: dos por planta, dos plantas.
    expect(expandPlan(context())).toEqual({
      units: 4,
      floors: 2,
      groundM2: 120,
      newM2: 240,
      freeFootprintM2: 130,
      surplusM2: 450,
    });
  });

  it("respeta una zona de una sola planta y, sin plantas publicadas, admite dos", () => {
    expect(
      expandPlan(context({ envelope: envelope({ floors: 1 }) })),
    ).toMatchObject({ units: 2, floors: 1, groundM2: 120 });
    expect(
      expandPlan(
        context({ envelope: envelope({ floors: null, floorsBasis: null }) }),
      ),
    ).toMatchObject({ units: 4, floors: 2 });
  });

  it("no pasa el construible que sobra", () => {
    // Sobran 70 m²: una sola unidad, en planta baja.
    expect(
      expandPlan(context({ envelope: envelope({ buildableM2: "220.00" }) })),
    ).toMatchObject({ units: 1, floors: 1, groundM2: 60 });
  });

  it.each([
    ["el FOS libre no llega a 60 m²", { footprintMaxM2: "209.00" }],
    ["la casa ya pasa el FOS", { footprintMaxM2: "100.00" }],
    ["la casa ya pasa el construible", { buildableM2: "150.00" }],
  ] as const)("%s: sin lugar", (_, overrides) => {
    const ctx = context({ envelope: envelope(overrides) });
    expect(expandPlan(ctx)).toBeNull();
    expect(gapsOf(ctx)).toEqual(["no_yard_surplus"]);
  });

  it("justo 60 m² libres alcanza", () => {
    expect(
      expandPlan(context({ envelope: envelope({ footprintMaxM2: "210.00" }) })),
    ).toMatchObject({ units: 2, groundM2: 60 });
  });
});

describe("deal-expand-1.2.0", () => {
  it("vende la casa como está y las unidades nuevas", () => {
    const result = expandCase(context());
    if (result.status !== "computed") throw new Error(result.status);
    // Neto 0,95 × 0,9475 = 0,900125; 1,15^1,5 = 1,233238; compra 1,07. La
    // obra se paga pareja entre los meses 3,6 y 14,4 de 18: × 0,901079.
    expect(result.houseUsd).toBe(100_000);
    expect(result.netHouseUsd).toBe(90_013);
    expect(result.netUnitsUsd).toBe(540_075); // 240 × 2.500 × 0,900125
    expect(result.constructionUsd).toBe(270_480); // 240 × 700 × 1,4 × 1,15
    // 540.075 / 1,233238 − 270.480 × 0,901079.
    expect(result.unitsContributionUsd).toBe(194_209);
    // (90.012,5 / 1,233238 + 194.208,8) / 1,07.
    expect(result.maxPurchaseUsd).toBe(249_717);
  });

  it("la casa vale a lo sumo su p50, y menos sin el patio", () => {
    const dear = expandCase(context({ priceUsd: 200_000 }));
    const smaller = expandCase(context(), 0.9);
    if (dear.status !== "computed" || smaller.status !== "computed")
      throw new Error("computed");
    expect(dear.houseUsd).toBe(120_000);
    expect(smaller.houseUsd).toBe(90_000);
  });

  it("sin que las unidades dejen en el estricto no hay caso", () => {
    // Estricto con el colchón de obra nueva y la obra en su momento:
    // 700 × 1,4 × 1,15 × 1,10 × 0,901079 × 1,233238 / 0,900125 = 1.530,47.
    const at = (p50: number) =>
      gapsOf(
        context({ newApartmentPerM2: { p25: p50 - 1, p50, p75: p50 + 1 } }),
      );
    expect(at(1_530)).toEqual(["units_leave_nothing"]);
    expect(at(1_531)).toBeNull();
  });

  it.each([
    [{ propertyType: "land" }, ["not_applicable"]],
    [{ propertyType: "apartment" }, ["not_applicable"]],
    [{ priceUsd: null }, ["no_price"]],
    [{ coveredAreaM2: null }, ["no_covered_area"]],
    [{ coveredAreaM2: 0 }, ["no_covered_area"]],
    [{ icc: null }, ["fx_unavailable"]],
    [{ band: null }, ["finished_band_unavailable"]],
    [{ apartmentPeers: 2 }, ["no_apartment_market"]],
    [{ newApartmentPerM2: null }, ["new_band_unavailable"]],
    [{ envelope: null }, ["no_location"]],
    [
      { envelope: { status: "unavailable", reason: "zoning_unknown" } },
      ["zoning_unknown"],
    ],
    [{ envelope: envelope({ landAreaM2: "2500.01" }) }, ["lot_too_large"]],
    [
      {
        purchasedObject: {
          kind: "horizontal_property_unit",
          basis: "listing_type",
          parcel: null,
        },
      },
      ["horizontal_property_unit"],
    ],
  ] as readonly (readonly [Partial<DealContext>, readonly string[]])[])(
    "nombra lo que falta: %o",
    (overrides, gaps) => {
      expect(gapsOf(context(overrides))).toEqual(gaps);
    },
  );

  it("el hash se mueve con el patio y no mueve el de los otros casos", () => {
    const a = expandCase(context());
    const b = expandCase(context(), 0.95);
    const flip = flipCase(context());
    if (
      a.status !== "computed" ||
      b.status !== "computed" ||
      flip.status !== "computed"
    )
      throw new Error("computed");
    expect(a.inputHash).not.toBe(b.inputHash);
    expect(a.inputHash).not.toBe(flip.inputHash);
  });

  it("el estrés mueve las unidades y deja la casa como está", () => {
    const ctx = context();
    const result = expandCase(ctx, 0.95);
    if (result.status !== "computed") throw new Error(result.status);
    const stress = dealStress({
      kind: "expand",
      context: ctx,
      cases: dealCases(ctx, { houseFactor: 0.95 }),
    });
    if (stress.status !== "computed") throw new Error(stress.status);
    const at = (value: string, works: number) =>
      stress.scenarios.find(
        (s) => s.value === value && s.worksFactor === works,
      )!.maxPurchaseUsd;
    expect(at("p50", 1)).toBe(result.maxPurchaseUsd);
    expect(at("p25", 1.1)).toBeLessThan(at("p50", 1.1));
    expect(at("p50", 1.1)).toBeLessThan(at("p50", 1));
    expect(stress.strict.maxPurchaseUsd).toBe(at("p50", 1.1));
  });
});

describe("el tope de unidades de la zona", () => {
  const capped = (maxUnits: number) =>
    ({
      status: "capped",
      maxUnits,
      m2PerUnit: 100,
      sewerMayRaise: false,
    }) as const;

  it("cuenta la casa que queda", () => {
    expect(expandPlan(context({ unitLimit: capped(3) }))).toMatchObject({
      units: 2,
      floors: 2,
      groundM2: 60,
    });
    expect(expandPlan(context({ unitLimit: capped(9) }))?.units).toBe(4);
  });

  it("sin vivienda admitida no hay caso", () => {
    expect(gapsOf(context({ unitLimit: { status: "no_housing" } }))).toEqual([
      "housing_not_admitted",
    ]);
  });

  it("mueve el hash de ampliar y no el de remodelar", () => {
    const hash = (
      result: ReturnType<typeof expandCase> | ReturnType<typeof flipCase>,
    ) => (result.status === "computed" ? result.inputHash : null);
    const free = context();
    const limited = context({ unitLimit: capped(9) });
    expect(hash(expandCase(limited))).not.toBe(hash(expandCase(free)));
    expect(hash(flipCase(free))).not.toBeNull();
    expect(hash(flipCase(limited))).toBe(hash(flipCase(free)));
  });
});
