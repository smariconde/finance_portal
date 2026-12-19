import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import type { DealContext } from "./deal-cases";
import { dealCases } from "./deal-cases.fixture";
import { dealStress } from "./deal-stress";
import {
  bandAtPercentile,
  dealBreakeven,
  type BreakevenKind,
} from "./deal-breakeven";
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

/** Un reparto de residuos lineal: R(k) = (k − 50) / 100, en log. */
const LINEAR_CURVE = Array.from({ length: 101 }, (_, k) => (k - 50) / 100);

const breakevenOf = (
  kind: BreakevenKind,
  ctx: DealContext = context(),
  saleCurve: readonly number[] | null = LINEAR_CURVE,
) => {
  const result = dealBreakeven({
    kind,
    context: ctx,
    cases: dealCases(ctx),
    saleCurve,
  });
  if (result.status !== "computed") throw new Error(result.reason);
  return result;
};

const variable = (result: ReturnType<typeof breakevenOf>, name: string) =>
  result.variables.find((entry) => entry.variable === name)!;

// Flip del contexto de `deal-stress`: precio 100.000, cocina y baños (8 meses,
// obra 31.500), venta tope p75 180.000. Venta neta A = 180.000 × 0,95 × 0,9475
// = 162.022,5 y G = 1,15^(8/12). Cierra si round(máximo) ≥ 100.000, o sea si
// el máximo sin redondear llega a 99.999,5.
describe("deal-breakeven-1.1.0", () => {
  it("una banda continua vuelve su p50 en el 50 y corre por el reparto", () => {
    const band = { p25: 140_000, p50: 160_000, p75: 180_000 };
    expect(bandAtPercentile(band, LINEAR_CURVE, 50)).toBe(160_000);
    expect(bandAtPercentile(band, LINEAR_CURVE, 60)).toBeCloseTo(
      160_000 * Math.exp(0.1),
      6,
    );
    // Entre percentiles enteros interpola el residuo.
    expect(bandAtPercentile(band, LINEAR_CURVE, 60.5)).toBeCloseTo(
      160_000 * Math.exp(0.105),
      6,
    );
  });

  it("flip: el quiebre de cada variable con las demás en el estricto", () => {
    const result = breakevenOf("flip");
    expect(result.closes).toBe(true);
    // Obra: (A / G − 31.500 × f) / 1,07 = 99.999,5 → f = 1,28916.
    expect(variable(result, "works_overrun")).toMatchObject({
      status: "breaks_at",
      direction: "lower_helps",
      strictValue: 0.25,
      breakeven: 0.289,
    });
    expect(variable(result, "works_overrun").slack).toBeCloseTo(
      0.0391621 / 1.25,
      5,
    );
    // Meses: 12 × ln(A / (99.999,5 × 1,07 + 39.375)) / ln 1,15 = 8,72.
    expect(variable(result, "months")).toMatchObject({
      status: "breaks_at",
      strictValue: 8,
      breakeven: 8.7,
    });
    expect(variable(result, "months").slack).toBeCloseTo(0.720576 / 8, 5);
    // Venta: la casa terminada en R* = (99.999,5 × 1,07 + 39.375) × G /
    // (0,95 × 0,9475), sin obra R* / 1,15; percentil 50 + 100 ln(v / 160.000).
    expect(variable(result, "sale_percentile")).toMatchObject({
      status: "breaks_at",
      direction: "higher_helps",
      strictValue: 50,
      breakeven: 47,
    });
    expect(variable(result, "sale_percentile").slack).toBeCloseTo(
      (50 - 46.962867) / 50,
      5,
    );
    // Ordenadas por holgura: obra 3,1 %, venta 6,1 %, meses 9,0 %.
    expect(result.variables.map((entry) => entry.variable)).toEqual([
      "works_overrun",
      "sale_percentile",
      "months",
    ]);
  });

  it("un quiebre justo en el borde: el precio igual al máximo del estricto", () => {
    // El máximo del estricto redondea a 101.152: a ese precio cierra justo.
    const ctx = context({ priceUsd: 101_152 });
    const stress = dealStress({
      kind: "flip",
      context: ctx,
      cases: dealCases(ctx),
    });
    expect(stress.status === "computed" && stress.passes).toBe(true);
    const result = breakevenOf("flip", ctx);
    expect(result.closes).toBe(true);
    const works = variable(result, "works_overrun");
    expect(works.breakeven).toBe(0.25);
    expect(works.slack).toBeLessThan(0.0001);
    // Un dólar más y ya no cierra: la misma variable pide mejorar.
    const over = breakevenOf("flip", context({ priceUsd: 101_153 }));
    expect(over.closes).toBe(false);
    expect(variable(over, "works_overrun").breakeven).toBe(0.25);
  });

  it("fuera del rango declarado dice siempre o nunca, no un número", () => {
    // A 20.000 cierra con la obra al doble y la venta en el percentil 1.
    const cheap = breakevenOf("flip", context({ priceUsd: 20_000 }));
    expect(variable(cheap, "works_overrun")).toMatchObject({
      status: "always_closes",
      breakeven: null,
      slack: null,
    });
    expect(variable(cheap, "sale_percentile").status).toBe("always_closes");
    // Un desarrollo de dos millones no cierra ni con la venta en el 99.
    const develop = breakevenOf("develop", context({ priceUsd: 2_000_000 }));
    expect(develop.closes).toBe(false);
    expect(variable(develop, "sale_percentile")).toMatchObject({
      status: "never_closes",
      breakeven: null,
    });
  });

  it("alquilar: el alquiler y la ocupación mueven el neto", () => {
    const result = breakevenOf("rent", context({ condition: "unknown" }));
    expect(result.closes).toBe(false);
    // (5.630 s / 0,05 − 17.500) / 1,07 = 99.999,5 → s = 1,10568; 600 × s.
    expect(variable(result, "rent")).toMatchObject({
      status: "breaks_at",
      direction: "higher_helps",
      strictValue: 600,
      breakeven: 663,
    });
    // La ocupación tendría que ser 0,92 × 1,10568 = 1,017: más que todo el año.
    expect(variable(result, "occupancy").status).toBe("never_closes");
    // Ni con la obra al costo: (5.630 / 0,05 − 14.000) / 1,07 = 92.157.
    expect(variable(result, "works_overrun").status).toBe("never_closes");
    // El alquiler, con holgura, va primero; las de fuera del rango al final.
    expect(result.variables[0].variable).toBe("rent");
    // Sin reparto de residuos no hay percentil de venta, y alquilar no vende.
    expect(result.variables.some((v) => v.variable === "sale_percentile")).toBe(
      false,
    );
  });

  it("sin reparto no hay percentil; sin caso no hay quiebres", () => {
    const flip = breakevenOf("flip", context(), null);
    expect(flip.variables.map((v) => v.variable).sort()).toEqual([
      "months",
      "works_overrun",
    ]);
    const ctx = context({ priceUsd: null });
    expect(
      dealBreakeven({
        kind: "flip",
        context: ctx,
        cases: dealCases(ctx),
        saleCurve: LINEAR_CURVE,
      }),
    ).toEqual({ status: "unavailable", reason: "case_unavailable" });
  });

  it("coherente con el estrés: el quiebre de la obra, puesto como colchón, cambia el veredicto", () => {
    const result = breakevenOf("flip");
    const at = (overrun: number) => {
      const ctx = context({
        parameters: { ...DEFAULT_DEAL_PARAMETERS, worksOverrun: overrun },
      });
      const stress = dealStress({
        kind: "flip",
        context: ctx,
        cases: dealCases(ctx),
      });
      return stress.status === "computed" && stress.passes;
    };
    const breakeven = variable(result, "works_overrun").breakeven!;
    expect(at(breakeven - 0.001)).toBe(true);
    expect(at(breakeven + 0.001)).toBe(false);
    // Y los meses, con el parámetro de su alcance.
    const months = variable(result, "months").breakeven!;
    const atMonths = (value: number) => {
      const ctx = context({
        parameters: { ...DEFAULT_DEAL_PARAMETERS, monthsSystems: value },
      });
      const stress = dealStress({
        kind: "flip",
        context: ctx,
        cases: dealCases(ctx),
      });
      return stress.status === "computed" && stress.passes;
    };
    expect(atMonths(months - 0.1)).toBe(true);
    expect(atMonths(months + 0.1)).toBe(false);
  });
});
