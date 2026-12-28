import { describe, expect, it } from "vitest";

import { DEFAULT_DEAL_PARAMETERS } from "../domain/deal-settings";
import { parseListingCapture } from "../domain/listing-capture";
import { createInMemoryListingStore } from "../infrastructure/in-memory-listing-store";
import {
  LAND_IN_PESOS_WITHOUT_AREA,
  SAME_HOUSE_THREE_AGENCIES,
} from "../infrastructure/synthetic-listings";
import { loadListingMarket } from "./listing-market";
import { readListingDeals } from "./listing-deals";
import {
  comparablesOf,
  measuredUnits,
  rateOn,
  readListingValuation,
  segmentOf,
} from "./listing-valuation";

const NOW = "2026-11-30T12:00:00.000Z";

async function marketOf(captures: readonly unknown[]) {
  const store = createInMemoryListingStore();
  for (const raw of captures) {
    const parsed = parseListingCapture(raw);
    if (!parsed.ok) throw new Error("fixture");
    await store.applyCapture(parsed.capture, parsed.capture.capturedAt);
  }
  return loadListingMarket(store, NOW);
}

describe("listing-valuation-1.4.0", () => {
  it("toma el tipo del día o el último antes, hasta siete días", () => {
    const rates = [
      { on: "2026-11-20", arsPerUsd: 1500 },
      { on: "2026-11-27", arsPerUsd: 1600 },
    ];
    expect(rateOn(rates, "2026-11-28")).toEqual(rates[1]);
    expect(rateOn(rates, "2026-11-27")).toEqual(rates[1]);
    expect(rateOn(rates, "2026-11-26")).toEqual(rates[0]);
    expect(rateOn(rates, "2026-12-05")).toBeNull();
    expect(rateOn(rates, "2026-11-19")).toBeNull();
    expect(rateOn([], "2026-11-28")).toBeNull();
  });

  it("una casa publicada por tres agencias entra una vez, al precio más bajo", async () => {
    const market = await marketOf(SAME_HOUSE_THREE_AGENCIES.captures);
    const reading = readListingValuation({
      market,
      locations: new Map(),
      rates: [],
    });
    const units = new Set(reading.units.values());
    expect(units.size).toBe(1);
    const [unit] = [...units];
    expect(unit.priceUsd).toBe(179_000);
    // Casa: la superficie cubierta desde `avm-comparable-1.1.0`.
    expect(unit.areaM2).toBe(180);
    expect(unit.usdPerM2).toBeCloseTo(179_000 / 180, 9);
    expect(reading.units.size).toBe(3);
    expect(reading.segments.get("house")).toMatchObject({
      status: "comparable_band_unavailable",
      n: 1,
      missing: 29,
    });
  });

  it("un alquiler de vivienda va al segmento de alquileres y no a la venta (1.2.0)", async () => {
    const [house] = SAME_HOUSE_THREE_AGENCIES.captures;
    const rent = {
      ...(house as object),
      operation: "rent",
      priceAmount: "900",
    };
    const reading = readListingValuation({
      market: await marketOf([rent]),
      locations: new Map(),
      rates: [],
    });
    expect(reading.units.size).toBe(0);
    expect(reading.excluded.not_for_sale).toBe(1);
    expect(reading.rentals.units).toHaveLength(1);
    expect(reading.rentals.units[0]).toMatchObject({
      propertyType: "house",
      priceUsd: 900,
      areaM2: 180,
      usdPerM2: 5,
    });
    // Un solo aviso no alcanza para un modelo.
    expect(reading.rentals.segment).toMatchObject({
      status: "comparable_band_unavailable",
      n: 1,
    });
    const none = readListingValuation({
      market: await marketOf(SAME_HOUSE_THREE_AGENCIES.captures),
      locations: new Map(),
      rates: [],
    });
    expect(none.rentals).toEqual({
      units: [],
      furnished: [],
      kinds: new Map(),
      excluded: new Map(),
      segment: null,
    });
  });

  it("lo amoblado va aparte y lo temporario o imposible queda afuera por nombre (1.3.0)", async () => {
    const [house] = SAME_HOUSE_THREE_AGENCIES.captures;
    const read = async (own: object) =>
      readListingValuation({
        market: await marketOf([
          {
            ...(house as object),
            operation: "rent",
            priceAmount: "900",
            ...own,
          },
        ]),
        locations: new Map(),
        rates: [],
      }).rentals;

    const plain = await read({});
    expect(plain.units).toHaveLength(1);
    expect([...plain.kinds.values()]).toEqual(["unknown"]);

    const furnished = await read({ rentalTerms: "furnished" });
    expect(furnished.units).toHaveLength(0);
    expect(furnished.furnished).toHaveLength(1);
    expect(furnished.segment).toBeNull();

    // Un valor por noche nunca entra, aunque el número pase por mensual.
    const nightly = await read({ rentalTerms: "temporary" });
    expect(nightly.units).toHaveLength(0);
    expect([...nightly.excluded.values()]).toEqual(["temporary"]);

    expect([
      ...(await read({ priceAmount: "280000" })).excluded.values(),
    ]).toEqual(["implausible_rent"]);
    expect([
      ...(await read({ coveredAreaM2: "44675" })).excluded.values(),
    ]).toEqual(["implausible_area"]);
  });

  it("un precio de puros unos es «sin precio», no un negocio (1.2.0)", async () => {
    const [house] = SAME_HOUSE_THREE_AGENCIES.captures;
    const read = async (priceAmount: string) =>
      readListingValuation({
        market: await marketOf([{ ...(house as object), priceAmount }]),
        locations: new Map(),
        rates: [],
      });
    expect((await read("111111")).excluded.no_price).toBe(1);
    expect((await read("111000")).units.size).toBe(1);
    expect((await read("99999")).units.size).toBe(1);
  });

  it("un terreno sin superficie se excluye por nombre; en pesos sin tipo, también", async () => {
    const market = await marketOf([LAND_IN_PESOS_WITHOUT_AREA]);
    const reading = readListingValuation({
      market,
      locations: new Map(),
      rates: [],
    });
    expect(reading.units.size).toBe(0);
    expect(reading.excluded.no_area).toBe(1);
    expect([...reading.excludedUnits.values()]).toEqual(["no_area"]);
    // Sin tipo de cambio tampoco hay precio en dólares: nulo, no cero.
    expect([...reading.unsized.values()]).toMatchObject([
      { propertyType: "land", priceUsd: null },
    ]);

    const withArea = await marketOf([
      { ...LAND_IN_PESOS_WITHOUT_AREA, landAreaM2: "300" },
    ]);
    const noRate = readListingValuation({
      market: withArea,
      locations: new Map(),
      rates: [],
    });
    expect(noRate.excluded.fx_unavailable).toBe(1);
  });

  it("pasa los pesos a dólares al mayorista del día del precio", async () => {
    const market = await marketOf([
      { ...LAND_IN_PESOS_WITHOUT_AREA, landAreaM2: "300" },
    ]);
    const reading = readListingValuation({
      market,
      locations: new Map(),
      // Capturado un viernes 6: vale el del 5, un día antes.
      rates: [{ on: "2026-11-05", arsPerUsd: 1600 }],
    });
    const [unit] = [...reading.units.values()];
    expect(unit.priceUsd).toBe(30_000);
    expect(unit.usdPerM2).toBe(100);
    expect(unit.areaM2).toBe(300);
  });

  describe("casas que publican su lote y no los metros cubiertos (1.4.0)", () => {
    const [base] = SAME_HOUSE_THREE_AGENCIES.captures;
    /** Casas distintas entre sí: ni fotos, ni texto, ni pin en común. */
    const measured = (count: number) =>
      Array.from({ length: count }, (_, index) => {
        const lot = 200 + (index % 10) * 40;
        const covered = lot * 0.4 + 60;
        return {
          ...(base as object),
          externalId: `SYN-LOT-${index}`,
          canonicalUrl: `https://www.remax.com.ar/listings/sintetica-lote-${index}`,
          priceAmount: String(Math.round(covered * (850 + (index % 5) * 40))),
          coveredAreaM2: String(covered),
          totalAreaM2: null,
          landAreaM2: String(lot),
          addressDeclared: null,
          latitude: null,
          longitude: null,
          descriptionSimhash: null,
          photoDhashes: [],
        };
      });
    const card = {
      ...(base as object),
      source: "lavoz-clasificados",
      externalId: "5600001",
      canonicalUrl:
        "https://clasificados.lavoz.com.ar/avisos/inmuebles/casa/5600001/casa-sintetica",
      pageKind: "search_result",
      priceAmount: "150000",
      coveredAreaM2: null,
      totalAreaM2: null,
      landAreaM2: "360",
      rooms: null,
      addressDeclared: null,
      latitude: null,
      longitude: null,
      descriptionSimhash: null,
      photoDhashes: [],
    };
    const KEY = "lavoz-clasificados.5600001";
    const read = async (count: number) => {
      const market = await marketOf([...measured(count), card]);
      return {
        market,
        valuation: readListingValuation({
          market,
          locations: new Map(),
          rates: [],
        }),
      };
    };

    it("tienen banda y metros estimados, y no enseñan a las demás", async () => {
      const { market, valuation } = await read(40);
      const unit = valuation.units.get(KEY)!;
      expect(unit.areaEstimate).toBeDefined();
      // 360 m² de lote: 204 cubiertos por la regla de las casas medidas.
      expect(unit.areaM2).toBeGreaterThan(190);
      expect(unit.areaM2).toBeLessThan(220);
      expect(valuation.excluded.no_area).toBe(0);
      expect(valuation.unsized.size).toBe(0);

      const segment = segmentOf(valuation, "house", unit)!;
      expect(segment).toMatchObject({ status: "published", valuedBy: "lot" });
      const covered = valuation.segments.get("house")!;
      expect(covered).toMatchObject({ status: "published", n: 40 });
      expect(
        covered.status === "published" && covered.units.has(unit.key),
      ).toBe(false);
      expect(measuredUnits(valuation)).toHaveLength(40);
      const [other] = measuredUnits(valuation);
      expect(comparablesOf(valuation, KEY).length).toBeGreaterThan(0);
      expect(
        comparablesOf(valuation, other.key).some(({ key }) => key === KEY),
      ).toBe(false);

      const deals = readListingDeals({
        listingKey: KEY,
        market,
        valuation,
        locations: new Map(),
        rates: [],
        parameters: DEFAULT_DEAL_PARAMETERS,
        now: NOW,
      })!;
      expect(deals.context.coveredAreaM2).toBe(unit.areaM2);
      expect(deals.quality.reasons).not.toContain("area_missing");
    });

    it("sin treinta casas medidas siguen esperando su ficha", async () => {
      const { valuation } = await read(12);
      expect(valuation.units.has(KEY)).toBe(false);
      expect(valuation.excluded.no_area).toBe(1);
      expect([...valuation.unsized.values()]).toMatchObject([
        { key: KEY, priceUsd: 150_000 },
      ]);
    });
  });
});
