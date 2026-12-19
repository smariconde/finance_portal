import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealContext } from "./deal-cases";
import { dealCases } from "./deal-cases.fixture";
import type { DealKind } from "./deal-kinds";
import { dealStress } from "./deal-stress";
import type { PurchasedObject } from "./purchased-object";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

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
    parameters: DEFAULT_DEAL_PARAMETERS,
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
    band: { p25: 140_000, p50: 160_000, p75: 180_000, areaM2: 200 },
    newApartmentPerM2: { p25: 1_400, p50: 1_600, p75: 1_800 },
    apartmentPeers: 12,
    envelope: ENVELOPE,
    barrioIncidence: { medianUsdPerM2: 150, n: 4, scope: "barrio" },
    located: true,
    ...overrides,
  };
}

const stressOf = (kind: DealKind, ctx: DealContext = context()) => {
  const stress = dealStress({ kind, context: ctx, cases: dealCases(ctx) });
  if (stress.status !== "computed") throw new Error(stress.reason);
  return stress;
};

// Compra 1,07; venta 0,9475; cocina y baños 100 m² × 700 × 0,45 = 31.500.
describe("deal-stress-4.0.0", () => {
  it("vivir: iguala comprarla con la obra hecha; el estricto es p50 y obra +25 %", () => {
    const stress = stressOf("livein", context({ priceUsd: 140_000 }));
    // p50 con la obra pasa el p75 y queda en 180.000:
    // (180.000 × 0,95 × 1,07 − 31.500 × 1,25) / 1,07 = 134.201.
    expect(stress.strict).toEqual({
      value: "p50",
      worksFactor: 1.25,
      maxPurchaseUsd: 134_201,
      closes: false,
      strict: true,
    });
    expect(stress.passes).toBe(false);
    expect(stress.requiredDropUsd).toBe(5_799);
    expect(stress.requiredDrop).toBeCloseTo(5_799 / 140_000, 10);
    // Sólo cierra con la obra al costo y el valor al p50 o al p75.
    expect(stress.scenarios.map((s) => s.closes)).toEqual([
      false,
      false,
      true,
      false,
      true,
      false,
    ]);
    expect(stress.closing).toBe(2);
  });

  it("pasa cuando el precio no supera el máximo del estricto, sin baja", () => {
    expect(stressOf("livein")).toMatchObject({
      passes: true,
      closing: 6,
      requiredDropUsd: 0,
      requiredDrop: 0,
    });
  });

  it("flip: la venta con la obra hecha crece al 15 % anual en el plazo de esa obra", () => {
    const stress = stressOf("flip");
    // 1,15^(8/12); (180.000 × 0,95 × 0,9475 / 1,0977 − 39.375) / 1,07.
    expect(stress.strict.maxPurchaseUsd).toBe(101_152);
    expect(stress.passes).toBe(true);
    // Un lavado de cara: 160.000 × 1,04, seis meses y 14.000 de obra.
    expect(
      stressOf("flip", context({ condition: "unknown" })).strict.maxPurchaseUsd,
    ).toBe(114_179);
  });

  it("alquilar: la renta neta es el 5 % de lo invertido y se mueve el alquiler", () => {
    const stress = stressOf("rent", context({ condition: "unknown" }));
    // 600 × 12 × 0,92 × 0,85 = 5.630; (5.630 / 0,05 − 14.000 × 1,25) / 1,07.
    expect(stress.strict.maxPurchaseUsd).toBe(88_879);
    // Lo que rinde a lo que piden: 5.630 / (100.000 × 1,07 + 17.500).
    expect(stress.rentYield).toBeCloseTo(5_630 / 124_500, 12);
    const at = (value: string) =>
      stress.scenarios.find((s) => s.value === value && s.worksFactor === 1)!
        .maxPurchaseUsd;
    expect(at("p25")).toBeLessThan(at("p50"));
    expect(at("p50")).toBeLessThan(at("p75"));
  });

  it("desarrollo: la venta al mes 30 y la obra en su momento, al 15 % anual y sin el margen del desarrollador", () => {
    const stress = stressOf("develop");
    // Ventas 600 × 0,8 × 1.600 × 0,95 × 0,9475 = 691.296 / 1,15^2,5;
    // obra 600 × 700 × 1,4 × 1,15 × 1,10 = 743.820 pagada pareja entre los
    // meses 6 y 24: × (e^−6k − e^−24k) / 18k = 0,841245, k = ln 1,15 / 12;
    // demolición 100 × 30 el primer día; todo / 1,07.
    expect(stress.strict.worksFactor).toBe(1.1);
    expect(stress.strict.maxPurchaseUsd).toBe(-132_053);
    expect(stress.passes).toBe(false);
  });

  it("la obra nueva se estresa con su colchón y la reforma con el suyo", () => {
    expect(stressOf("develop").strict.worksFactor).toBe(1.1);
    expect(stressOf("flip").strict.worksFactor).toBe(1.25);
  });

  it("sólo alquilar dice cuánto rinde", () => {
    expect(stressOf("flip").rentYield).toBeNull();
    expect(stressOf("livein").rentYield).toBeNull();
  });

  it("lee el retorno, la renta, el colchón y la baja del owner", () => {
    const own = (change: Partial<typeof DEFAULT_DEAL_PARAMETERS>) =>
      context({
        condition: "unknown",
        parameters: { ...DEFAULT_DEAL_PARAMETERS, ...change },
      });
    const max = (kind: DealKind, ctx: DealContext) =>
      stressOf(kind, ctx).strict.maxPurchaseUsd;
    // Pedir menos deja pagar más, y lo de uno no toca al otro.
    expect(max("flip", own({ annualReturn: 0.1 }))).toBeGreaterThan(
      max("flip", own({})),
    );
    expect(max("flip", own({ rentYield: 0.08 }))).toBe(max("flip", own({})));
    // (5.630 / 0,08 − 17.500) / 1,07.
    expect(max("rent", own({ rentYield: 0.08 }))).toBe(49_416);
    expect(max("rent", own({ annualReturn: 0.1 }))).toBe(max("rent", own({})));
    expect(stressOf("flip", own({ almostWithin: 0.3 })).almostWithin).toBe(0.3);
    // Sin colchón queda un solo renglón de obra.
    const exact = stressOf("flip", own({ worksOverrun: 0 }));
    expect(exact.scenarios).toHaveLength(3);
    expect(exact.strict).toMatchObject({ value: "p50", worksFactor: 1 });
  });

  it("sin caso no hay estrés", () => {
    const ctx = context({ priceUsd: null });
    for (const kind of ["livein", "flip", "rent"] as const)
      expect(dealStress({ kind, context: ctx, cases: dealCases(ctx) })).toEqual(
        { status: "unavailable", reason: "case_unavailable" },
      );
  });
});
