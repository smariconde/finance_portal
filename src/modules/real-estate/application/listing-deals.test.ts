import { describe, expect, it } from "vitest";

import { DECLARED_ICC_CORDOBA, PARKING } from "../domain/deal-parameters";
import type { DealContext } from "../domain/deal-cases";
import { dealCases } from "../domain/deal-cases.fixture";
import { dealStress } from "../domain/deal-stress";
import type { PortfolioEntry } from "../domain/listing-portfolio";
import {
  iccInUsd,
  parkingRent,
  scopeOutcomes,
  unitRemodelScope,
  type ListingDeals,
} from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import {
  dealParameters,
  DEFAULT_DEAL_PARAMETERS,
  NO_SETTINGS,
} from "../domain/deal-settings";

describe("iccInUsd", () => {
  it("convierte el ICC declarado al mayorista del cierre de su mes", () => {
    const icc = iccInUsd(
      [
        { on: "2026-10-29", arsPerUsd: 1500 },
        { on: "2026-10-30", arsPerUsd: 1537.3487 },
        { on: "2026-11-02", arsPerUsd: 1544.6507 },
      ],
      DEFAULT_DEAL_PARAMETERS,
    );
    expect(icc).toEqual({
      month: DECLARED_ICC_CORDOBA.month,
      usdPerM2: Number(DECLARED_ICC_CORDOBA.arsPerM2) / 1537.3487,
      rateOn: "2026-10-30",
      arsPerUsd: 1537.3487,
    });
    expect(Math.round(icc!.usdPerM2)).toBe(694);
  });

  it("sin tipo de cambio dentro de los siete días no convierte", () => {
    expect(iccInUsd([], DEFAULT_DEAL_PARAMETERS)).toBeNull();
    expect(
      iccInUsd(
        [{ on: "2026-10-20", arsPerUsd: 1500 }],
        DEFAULT_DEAL_PARAMETERS,
      ),
    ).toBeNull();
  });
});

describe("iccInUsd con el ICC del owner", () => {
  it("usa su mes y su dólar de cierre", () => {
    expect(
      iccInUsd(
        [{ on: "2026-11-30", arsPerUsd: 1_600 }],
        dealParameters({
          ...NO_SETTINGS,
          values: { iccArsPerM2: 1_120_000 },
          iccMonth: "2026-11",
        }),
      ),
    ).toEqual({
      month: "2026-11",
      usdPerM2: 700,
      rateOn: "2026-11-30",
      arsPerUsd: 1_600,
    });
  });
});

describe("parkingRent", () => {
  const RATES = [{ on: PARKING.rentDeclaredOn, arsPerUsd: 1_000 }];
  const marketOf = (
    count: number,
    overrides: { status?: string; operation?: string } = {},
  ) => {
    const listings = new Map();
    const members = new Map();
    const histories = new Map();
    for (let index = 0; index < count; index += 1) {
      const amount = String(60_000 + index * 1_000);
      members.set(`u${index}`, [`l${index}`]);
      histories.set(`u${index}`, {
        currentPrice: { amount, currency: "ARS" },
      });
      listings.set(`l${index}`, {
        revisions: [
          {
            status: overrides.status ?? "active",
            observedAt: "2026-12-08T10:00:00.000Z",
            facts: {
              operation: overrides.operation ?? "rent",
              propertyType: "parking",
              priceAmount: amount,
              priceCurrency: "ARS",
            },
          },
        ],
      });
    }
    return {
      listings,
      histories,
      units: { members },
    } as unknown as ListingMarketReading;
  };
  const declared = {
    basis: "declared",
    n: null,
    usdPerMonth: { p25: 70, p50: 100, p75: 130 },
  };

  it("con menos de 30 avisos usa el declarado", () => {
    expect(
      parkingRent({
        market: marketOf(29),
        rates: RATES,
        parameters: DEFAULT_DEAL_PARAMETERS,
      }),
    ).toEqual(declared);
  });

  it("con 30 avisos activos manda la banda; ventas y bajas no cuentan", () => {
    const reading = parkingRent({
      market: marketOf(30),
      rates: RATES,
      parameters: DEFAULT_DEAL_PARAMETERS,
    });
    expect(reading).toMatchObject({ basis: "listings", n: 30 });
    expect(reading!.usdPerMonth.p50).toBeCloseTo(74.5, 10);
    for (const other of [{ status: "removed" }, { operation: "sale" }])
      expect(
        parkingRent({
          market: marketOf(40, other),
          rates: RATES,
          parameters: DEFAULT_DEAL_PARAMETERS,
        }),
      ).toEqual(declared);
  });

  it("el alquiler del owner se convierte el día en que lo puso, con el mismo ±30 %", () => {
    const reading = parkingRent({
      market: marketOf(0),
      rates: [...RATES, { on: "2026-12-10", arsPerUsd: 2_000 }],
      parameters: dealParameters({
        ...NO_SETTINGS,
        values: { parkingRentArs: 120_000 },
        parkingRentOn: "2026-12-10",
      }),
    });
    expect(reading).toMatchObject({ basis: "declared", n: null });
    expect(reading!.usdPerMonth.p25).toBeCloseTo(42, 10);
    expect(reading!.usdPerMonth.p50).toBeCloseTo(60, 10);
    expect(reading!.usdPerMonth.p75).toBeCloseTo(78, 10);
  });

  it("sin tipo de cambio no hay alquiler", () => {
    expect(
      parkingRent({
        market: marketOf(0),
        rates: [],
        parameters: DEFAULT_DEAL_PARAMETERS,
      }),
    ).toBeNull();
  });
});

describe("unitRemodelScope", () => {
  const market = {
    units: {
      unitOf: new Map([
        ["a.1", "u"],
        ["a.2", "u"],
      ]),
      members: new Map([["u", ["a.1", "a.2"]]]),
    },
  } as unknown as ListingMarketReading;
  const scope = (
    chosenScope: "finishes" | "full" | null,
    recordedAt: string,
  ): PortfolioEntry => ({
    sequence: 1,
    recordedAt,
    kind: "scope",
    chosenScope,
  });

  it("vale para la casa: la última elección en cualquiera de sus avisos", () => {
    const portfolio = new Map([
      ["a.1", [scope("finishes", "2026-12-01T12:00:00.000Z")]],
      ["a.2", [scope("full", "2026-12-02T12:00:00.000Z")]],
    ]);
    for (const key of ["a.1", "a.2"])
      expect(unitRemodelScope(market, key, portfolio, "unknown")).toMatchObject(
        { scope: "full", basis: "owner" },
      );
    expect(unitRemodelScope(market, "a.3", portfolio, "unknown")).toBeNull();
  });

  it("volver a la automática desde un aviso deshace la elección del otro", () => {
    const portfolio = new Map([
      ["a.1", [scope("full", "2026-12-01T12:00:00.000Z")]],
      ["a.2", [scope(null, "2026-12-02T12:00:00.000Z")]],
    ]);
    expect(unitRemodelScope(market, "a.1", portfolio, "unknown")).toBeNull();
  });
});

describe("scopeOutcomes", () => {
  const context: DealContext = {
    listingKey: "remax-ar.a",
    parameters: DEFAULT_DEAL_PARAMETERS,
    propertyType: "house",
    purchasedObject: {
      kind: "whole_parcel",
      basis: "listing_type",
      parcel: null,
    },
    condition: "unknown",
    priceUsd: 60_000,
    coveredAreaM2: 100,
    icc: {
      month: "2026-10",
      usdPerM2: 700,
      rateOn: "2026-10-30",
      arsPerUsd: 1_500,
    },
    band: { p25: 80_000, p50: 100_000, p75: 130_000, areaM2: 100 },
    newApartmentPerM2: null,
    apartmentPeers: 0,
    envelope: null,
    barrioIncidence: null,
    located: true,
  };
  const dealsOf = (ctx: DealContext) => {
    const cases = dealCases(ctx);
    return {
      context: ctx,
      cases,
      stresses: { flip: dealStress({ kind: "flip", context: ctx, cases }) },
    } as unknown as ListingDeals;
  };

  it("las tres obras, y la vigente da lo mismo que el caso de la ficha", () => {
    const deals = dealsOf(context);
    const outcomes = scopeOutcomes(deals);
    expect(outcomes.map(({ scope }) => scope)).toEqual([
      "finishes",
      "systems",
      "full",
    ]);
    const current = deals.stresses.flip;
    if (current.status !== "computed") throw new Error("flip must compute");
    // Sin estado publicado se supone la más barata.
    expect(outcomes[0]!.flip!.strict).toEqual(current.strict);
    const max = outcomes.map(({ flip }) => flip!.strict.maxPurchaseUsd);
    expect(new Set(max).size).toBe(3);
  });

  it("sin precio no hay cuenta, y un terreno no se remodela", () => {
    expect(
      scopeOutcomes(dealsOf({ ...context, priceUsd: null })).map(
        ({ flip }) => flip,
      ),
    ).toEqual([null, null, null]);
    expect(
      scopeOutcomes(dealsOf({ ...context, propertyType: "land" })),
    ).toEqual([]);
  });
});
