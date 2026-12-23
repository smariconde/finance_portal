import { describe, expect, it } from "vitest";

import type { BuildableEnvelope } from "./buildable-envelope";
import { BREAKEVEN_KINDS } from "./deal-breakeven";
import type { DealContext } from "./deal-cases";
import { dealCases } from "./deal-cases.fixture";
import { dealLedger, dealLedgers, type DealLedger } from "./deal-ledger";
import { dealStress } from "./deal-stress";
import { DEFAULT_DEAL_PARAMETERS } from "./deal-settings";

const ENVELOPE: BuildableEnvelope = {
  status: "computed",
  areaBasis: "parcel",
  landAreaM2: "600.00",
  footprintMaxM2: "420.00",
  fot: "2",
  fotMaxM2: "1200.00",
  floors: 5,
  floorsBasis: "published",
  heightBoundM2: "2100.00",
  buildableM2: "1200.00",
  binding: "fot",
  sensitivity: [
    { fot: "1.7", buildableM2: "1020.00" },
    { fot: "2", buildableM2: "1200.00" },
    { fot: "2.3", buildableM2: "1380.00" },
  ],
};

const HOUSE: DealContext = {
  listingKey: "remax-ar.a",
  parameters: DEFAULT_DEAL_PARAMETERS,
  propertyType: "house",
  purchasedObject: {
    kind: "whole_parcel",
    basis: "listing_type",
    parcel: null,
  },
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
};

const CASES = dealCases(HOUSE, {
  houseFactor: 0.95,
  parking: {
    rent: {
      usdPerMonth: { p25: 50, p50: 65, p75: 80 },
      basis: "declared",
      n: null,
    },
    demand: { units: 700, buildings: 12 },
    roofRequired: false,
  },
});

const near = (value: number, expected: number, within = 3) =>
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(within);

/** Las fórmulas de la guía `property:math`, sobre las cifras del desglose. */
function maxFromGuide(ledger: DealLedger, name: "base" | "strict"): number {
  const { factors } = ledger;
  const scenario = ledger[name];
  if (scenario.rent !== null)
    return (
      (scenario.rent.netYearUsd / factors.requiredYield! - scenario.worksUsd) /
      factors.buy
    );
  const today = scenario.sale!.netUsd / factors.requiredGrowth!;
  const works = scenario.works.reduce(
    (sum, work) =>
      sum +
      work.usd * (work.item === "construction" ? factors.worksDiscount! : 1),
    0,
  );
  return (today - works) / factors.buy;
}

describe("deal-ledger-1.0.0", () => {
  const ledgers = dealLedgers(HOUSE, CASES);

  it("desglosa los cinco negocios de una casa que los admite todos", () => {
    expect(ledgers.map((ledger) => ledger.kind)).toEqual([...BREAKEVEN_KINDS]);
  });

  it("su máximo es el del estricto y el del base de deal-stress", () => {
    for (const ledger of ledgers) {
      const stress = dealStress({
        kind: ledger.kind,
        context: HOUSE,
        cases: CASES,
      });
      if (stress.status !== "computed") throw new Error(stress.reason);
      expect(ledger.strict.maxPurchaseUsd).toBe(stress.strict.maxPurchaseUsd);
      expect(ledger.base.maxPurchaseUsd).toBe(
        stress.scenarios.find((s) => s.value === "p50" && s.worksFactor === 1)!
          .maxPurchaseUsd,
      );
    }
  });

  it("cada cifra se rehace con las fórmulas de la guía", () => {
    for (const ledger of ledgers)
      for (const name of ["base", "strict"] as const) {
        const scenario = ledger[name];
        const { factors } = ledger;
        near(scenario.purchaseUsd, HOUSE.priceUsd! * factors.buy);
        near(scenario.investedUsd, scenario.purchaseUsd + scenario.worksUsd);
        near(
          scenario.worksUsd,
          scenario.works.reduce((sum, work) => sum + work.usd, 0),
        );
        if (scenario.sale !== null) {
          near(
            scenario.sale.netUsd,
            scenario.sale.listUsd *
              (1 - factors.closingDiscount) *
              factors.sell,
          );
          near(
            scenario.sale.profitUsd,
            scenario.sale.netUsd - scenario.investedUsd,
          );
        } else
          near(
            scenario.rent!.netYearUsd,
            scenario.rent!.grossYearUsd *
              factors.occupancy! *
              (1 - factors.expenses!),
          );
        // Al 5 % de renta, un dólar redondeado son veinte de precio.
        near(scenario.maxPurchaseUsd, maxFromGuide(ledger, name), 25);
      }
  });

  it("sin precio o sin caso no hay desglose, nunca ceros", () => {
    const unpriced = { ...HOUSE, priceUsd: null };
    expect(dealLedgers(unpriced, dealCases(unpriced))).toEqual([]);
    const unbanded = { ...HOUSE, band: null };
    expect(dealLedger("flip", unbanded, dealCases(unbanded))).toBeNull();
  });
});

/** El departamento con que el owner probó la función, congelado (`F15-15`). */
describe("Santa Rosa 2500", () => {
  const context: DealContext = {
    ...HOUSE,
    propertyType: "apartment",
    purchasedObject: {
      kind: "horizontal_property_unit",
      basis: "listing_type",
      parcel: null,
    },
    condition: "unknown",
    priceUsd: 42_000,
    coveredAreaM2: 41,
    // 41 m² × ICC × 0,20 = 5.688 de una obra liviana.
    icc: { ...HOUSE.icc!, usdPerM2: 5_688 / 41 / 0.2 },
    band: { p25: 49_781, p50: 60_310, p75: 73_571, areaM2: 41 },
    newApartmentPerM2: null,
    envelope: null,
  };
  const cases = dealCases(context, {
    rent: {
      monthlyUsd: { p25: 400, p50: 456, p75: 520 },
      basis: "listings",
      n: 83,
      peers: 8,
    },
  });

  it("flip: capital, venta neta, ganancia, retorno y máximo", () => {
    const { base, factors } = dealLedger("flip", context, cases)!;
    expect(base).toMatchObject({
      purchaseUsd: 44_940,
      worksUsd: 5_688,
      investedUsd: 50_628,
      sale: { listUsd: 62_722, closeUsd: 59_586, netUsd: 56_458 },
    });
    const { strict } = dealLedger("flip", context, cases)!;
    expect(strict).toMatchObject({
      worksUsd: 7_110,
      investedUsd: 52_050,
      sale: { profitUsd: 4_408 },
      maxPurchaseUsd: 42_558,
    });
    expect(strict.sale!.returnOnInvested).toBeCloseTo(0.0847, 4);
    expect(factors).toMatchObject({ buy: 1.07, sell: 0.9475, months: 6 });
  });

  it("la oferta del owner se calcula con los factores publicados", () => {
    // USD 37.500, obra total 3.000, 120 por mes seis meses y cierre 52.000.
    const { factors } = dealLedger("flip", context, cases)!;
    const invested = 37_500 * factors.buy + 3_000 + 6 * 120;
    const net = 52_000 * factors.sell;
    expect(Math.round(invested)).toBe(43_845);
    expect(net - invested).toBeCloseTo(5_425, 0);
    expect((net - invested) / invested).toBeCloseTo(0.1237, 4);
  });

  it("renta: el neto del año y lo que rinde sobre lo invertido", () => {
    const { strict } = dealLedger("rent", context, cases)!;
    expect(strict.rent!.netYearUsd).toBe(4_279);
    expect(strict.rent!.netYield).toBeCloseTo(0.0822, 4);
  });
});
