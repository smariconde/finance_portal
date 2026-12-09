import { describe, expect, it } from "vitest";

import { DECLARED_ICC_CORDOBA, PARKING } from "../domain/deal-parameters";
import { iccInUsd, parkingRent } from "./listing-deals";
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
