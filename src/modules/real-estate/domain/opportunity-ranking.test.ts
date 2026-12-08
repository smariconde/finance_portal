import { describe, expect, it } from "vitest";

import type { AvmUnit, AvmUnitReading } from "./avm-comparable";
import type { BestUse, BestUseKind } from "./best-use";
import type { Staleness, UnitHistory } from "./listing-price-history";
import {
  bandZone,
  barrioComparison,
  filterOpportunities,
  matchesListingScope,
  NO_FILTER,
  rankOpportunities,
  type OpportunityCandidate,
} from "./opportunity-ranking";

const NOW = "2026-11-30T12:00:00.000Z";
const COVERAGE = "2026-11-01T00:00:00.000Z";

function history(overrides: Partial<UnitHistory> = {}): UnitHistory {
  return {
    version: "listing-price-history-1.3.0",
    operation: "sale",
    propertyType: "apartment",
    firstSeenAt: COVERAGE,
    listedSince: COVERAGE,
    listedAfter: null,
    daysListed: 29,
    daysListedAtMost: null,
    seenSinceCoverageStart: true,
    removed: false,
    activeListings: 1,
    currentPrice: { amount: "100000", currency: "USD" },
    initialPrice: { amount: "100000", currency: "USD" },
    priceCutCount: 0,
    priceCutTotal: "0",
    priceCutTotalGap: null,
    lastPriceChangeAt: null,
    lastPriceCut: null,
    relistCount: 0,
    agencies: 1,
    duplicateSpread: null,
    lastSeenAt: NOW,
    notSeenSince: null,
    ...overrides,
  };
}

function avmUnit(key: string, overrides: Partial<AvmUnit> = {}): AvmUnit {
  return {
    key,
    propertyType: "apartment",
    usdPerM2: 1500,
    priceUsd: 90_000,
    areaM2: 60,
    landAreaM2: null,
    rooms: 2,
    bathrooms: 1,
    parkingSpaces: null,
    ageYears: null,
    floor: null,
    amenities: [],
    condition: "unknown",
    legalFlags: [],
    detailSeen: true,
    barrio: "nueva-cordoba",
    landValue: null,
    month: "2026-11",
    latitude: null,
    longitude: null,
    ...overrides,
  };
}

function reading(key: string, percentile: number): AvmUnitReading {
  return {
    key,
    bandPerM2: { p25: 1400, p50: 1600, p75: 1800 },
    bandTotal: { p25: 84_000, p50: 96_000, p75: 108_000 },
    percentile,
    barrioUnits: 10,
    barrioShrunk: true,
  };
}

const UNDECIDED: Staleness = {
  stale: null,
  reason: "coverage_too_short",
  n: 10,
};

function ranked(
  key: string,
  percentile: number,
  options: {
    unit?: Partial<AvmUnit>;
    history?: Partial<UnitHistory>;
    staleness?: Staleness;
    bestUse?: BestUse;
  } = {},
): OpportunityCandidate {
  return {
    key,
    unitKey: key,
    history: history(options.history),
    staleness: options.staleness ?? UNDECIDED,
    bestUse: options.bestUse,
    valuation: {
      status: "ranked",
      unit: avmUnit(key, options.unit),
      reading: reading(key, percentile),
    },
  };
}

/** Un mejor uso con el margen dado sobre un precio de 100.000. */
function use(margin: number | null, kind: BestUseKind = "flip"): BestUse {
  const option =
    margin === null
      ? null
      : {
          kind,
          margin,
          stress: {
            status: "computed" as const,
            version: "deal-stress-3.0.0" as const,
            kind,
            priceUsd: 100_000,
            scenarios: [],
            closing: margin >= 0 ? 1 : 0,
            strict: {
              value: "p50" as const,
              worksFactor: 1.25,
              maxPurchaseUsd: 100_000 * (1 + margin),
              closes: margin >= 0,
            },
            passes: margin >= 0,
            requiredDropUsd: Math.max(0, -margin * 100_000),
            requiredDrop: Math.max(0, -margin),
          },
        };
  return {
    version: "best-use-1.3.0",
    best: option,
    second: null,
    options: option === null ? [] : [option],
    discarded:
      option === null ? [{ kind: "flip", reason: "not_applicable" }] : [],
  };
}

describe("opportunity-ranking-1.4.0", () => {
  it("ordena por el margen del mejor uso y deja lo que no tiene negocio al final, por percentil", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5, { bestUse: use(null) }),
        ranked("remax-ar.b", 90, { bestUse: use(-0.3) }),
        ranked("remax-ar.c", 40, { bestUse: use(0.12, "develop") }),
        ranked("remax-ar.d", 2),
        ranked("remax-ar.e", 60, { bestUse: use(-0.3) }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.version).toBe("opportunity-ranking-1.4.0");
    expect(result.ranked.map((item) => item.key)).toEqual([
      "remax-ar.c",
      // Mismo margen: el percentil desempata.
      "remax-ar.e",
      "remax-ar.b",
      // Sin negocio: por percentil, haya o no lectura del mejor uso.
      "remax-ar.d",
      "remax-ar.a",
    ]);
    expect(result.ranked[0].bestUse?.best?.kind).toBe("develop");
    expect(result.ranked.at(-2)!.bestUse).toBeNull();
  });

  it("cuenta lo que pasa en el estricto dentro del alcance", () => {
    const reading = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5, { bestUse: use(0.05) }),
        ranked("remax-ar.b", 50, { bestUse: use(0) }),
        ranked("remax-ar.c", 70, { bestUse: use(-0.01) }),
      ],
      now: NOW,
      baseline: null,
    });
    const all = filterOpportunities(reading, NO_FILTER);
    expect(all.summary.verdicts.passes).toBe(2);
    expect(Object.values(all.summary.verdicts).reduce((a, b) => a + b, 0)).toBe(
      all.ranked.length,
    );
    expect(
      filterOpportunities(reading, {
        ...NO_FILTER,
        focus: "best_use_passes",
      }).ranked.map((item) => item.key),
    ).toEqual(["remax-ar.a", "remax-ar.b"]);
  });
});

describe("opportunity-ranking-1.0.0", () => {
  it("ordena por percentil ascendente y desempata por clave", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.c", 80),
        ranked("remax-ar.b", 10),
        ranked("remax-ar.a", 10),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.ranked.map((item) => item.key)).toEqual([
      "remax-ar.a",
      "remax-ar.b",
      "remax-ar.c",
    ]);
  });

  it("la zona compara el precio en dólares enteros con la banda total", () => {
    const band = { p25: 84_000, p50: 96_000, p75: 108_000 };
    expect(bandZone(83_999, band)).toBe("below_p25");
    expect(bandZone(84_000, band)).toBe("p25_p50");
    expect(bandZone(96_000, band)).toBe("p25_p50");
    expect(bandZone(108_000, band)).toBe("p50_p75");
    expect(bandZone(108_001, band)).toBe("above_p75");
  });

  it("marca un precio menor que la mitad del p25, y no en el borde", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.far", 0, { unit: { priceUsd: 41_999 } }),
        ranked("remax-ar.edge", 1, { unit: { priceUsd: 42_000 } }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.ranked.map((item) => [item.key, item.farBelowBand])).toEqual([
      ["remax-ar.far", true],
      ["remax-ar.edge", false],
    ]);
    // `1.2.0`: fuera de la lista y de los conteos salvo que se pida.
    const hidden = filterOpportunities(result, NO_FILTER);
    expect(hidden.ranked.map((item) => item.key)).toEqual(["remax-ar.edge"]);
    expect(hidden.hiddenFarBelow).toBe(1);
    expect(hidden.summary.belowP25).toBe(
      hidden.ranked.filter((item) => item.zone === "below_p25").length,
    );
    const shown = filterOpportunities(result, NO_FILTER, {
      includeFarBelow: true,
    });
    expect(shown.ranked.map((item) => item.key)).toEqual([
      "remax-ar.far",
      "remax-ar.edge",
    ]);
    expect(shown.hiddenFarBelow).toBe(0);
  });

  it("una unidad sin banda no se ordena y dice por qué, con lo que falta", () => {
    const result = rankOpportunities({
      candidates: [
        {
          key: "remax-ar.ph",
          unitKey: "remax-ar.ph",
          history: history({ propertyType: "ph" }),
          staleness: UNDECIDED,
          valuation: {
            status: "band_unavailable",
            unit: avmUnit("remax-ar.ph", { propertyType: "ph" }),
            missingUnits: 2,
          },
        },
        {
          key: "remax-ar.x",
          unitKey: "remax-ar.x",
          history: history({ currentPrice: null }),
          staleness: UNDECIDED,
          valuation: { status: "excluded", reason: "no_price" },
        },
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.ranked).toEqual([]);
    expect(
      result.unranked.map((item) => [
        item.key,
        item.reason,
        item.missingUnits,
        item.priceUsd,
      ]),
    ).toEqual([
      ["remax-ar.ph", "comparable_band_unavailable", 2, 90_000],
      ["remax-ar.x", "no_price", null, null],
    ]);
  });

  it("cada alerta trae su cifra", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5, {
          unit: { priceUsd: 80_000 },
          history: {
            priceCutCount: 2,
            priceCutTotal: "0.1",
            relistCount: 1,
            firstSeenAt: "2026-11-28T00:00:00.000Z",
            daysListedAtMost: 3,
          },
          staleness: { stale: true, p75Days: 20, n: 40 },
        }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.ranked[0].alerts).toEqual([
      { kind: "price_cut", count: 2, cumulative: "0.1" },
      { kind: "stale", daysListed: 29, p75Days: 20 },
      { kind: "new_below_p25", firstSeenAt: "2026-11-28T00:00:00.000Z" },
      { kind: "relist", count: 1 },
    ]);
    expect(result.staleGap).toBeNull();
  });

  it("nuevo debajo del p25 pide las dos cosas y un alta acotada a siete días", () => {
    const result = rankOpportunities({
      candidates: [
        // Alta de hace dos días pero dentro de la banda.
        ranked("remax-ar.a", 40, { history: { daysListedAtMost: 2 } }),
        // Debajo del p25 y visto hace poco, pero sin cota del alta: un aviso
        // viejo encontrado en una página profunda no es nuevo.
        ranked("remax-ar.b", 5, {
          unit: { priceUsd: 80_000 },
          history: { firstSeenAt: "2026-11-28T00:00:00.000Z" },
        }),
        // Debajo del p25 con el alta acotada a más de siete días.
        ranked("remax-ar.c", 5, {
          unit: { priceUsd: 80_000 },
          history: { daysListedAtMost: 8 },
        }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.ranked.flatMap((item) => item.alerts)).toEqual([]);
  });

  it("sin línea de base no marca nada desde la visita; con ella, lo nuevo y las bajas después", () => {
    const candidates = [
      ranked("remax-ar.new", 50, {
        history: {
          firstSeenAt: "2026-11-29T00:00:00.000Z",
          daysListedAtMost: 2,
        },
      }),
      // Visto por primera vez después de la visita, pero viejo.
      ranked("remax-ar.deep", 50, {
        history: { firstSeenAt: "2026-11-29T00:00:00.000Z" },
      }),
      ranked("remax-ar.cut", 50, {
        history: {
          priceCutCount: 1,
          lastPriceCut: {
            from: { amount: "110000", currency: "USD" },
            to: { amount: "100000", currency: "USD" },
            fraction: "0.0909",
            at: "2026-11-29T10:00:00.000Z",
          },
        },
      }),
      ranked("remax-ar.old", 50, {
        history: {
          priceCutCount: 1,
          lastPriceCut: {
            from: { amount: "110000", currency: "USD" },
            to: { amount: "100000", currency: "USD" },
            fraction: "0.0909",
            at: "2026-11-20T10:00:00.000Z",
          },
        },
      }),
    ];
    expect(
      rankOpportunities({ candidates, now: NOW, baseline: null }).ranked.every(
        (item) => item.sinceVisit.length === 0,
      ),
    ).toBe(true);
    const marked = rankOpportunities({
      candidates,
      now: NOW,
      baseline: "2026-11-28T00:00:00.000Z",
    });
    expect(
      Object.fromEntries(
        marked.ranked.map((item) => [item.key, item.sinceVisit]),
      ),
    ).toEqual({
      "remax-ar.cut": ["price_cut"],
      "remax-ar.deep": [],
      "remax-ar.new": ["new"],
      "remax-ar.old": [],
    });
  });

  it("el estancamiento sin decidir se nombra una vez, nunca como «no estancado»", () => {
    const result = rankOpportunities({
      candidates: [ranked("remax-ar.a", 50)],
      now: NOW,
      baseline: null,
    });
    expect(result.staleGap).toBe("coverage_too_short");
    expect(result.ranked[0].alerts).toEqual([]);
  });

  it("la mediana del barrio es de los otros, pide tres y no cae a la ciudad", () => {
    const subject = avmUnit("remax-ar.s", { usdPerM2: 1200 });
    const peers = [1000, 1500, 2000, 9000].map((value, index) =>
      avmUnit(`remax-ar.p${index}`, { usdPerM2: value }),
    );
    const other = avmUnit("remax-ar.o", { barrio: "centro", usdPerM2: 100 });
    const house = avmUnit("remax-ar.h", {
      propertyType: "house",
      usdPerM2: 100,
    });
    const compared = barrioComparison(subject, [
      subject,
      ...peers,
      other,
      house,
    ]);
    expect(compared).toEqual({
      status: "compared",
      scope: "barrio",
      medianUsdPerM2: 1750,
      n: 4,
      gap: 1200 / 1750 - 1,
    });
    expect(barrioComparison(subject, [subject, ...peers.slice(0, 2)])).toEqual({
      status: "barrio_too_small",
      n: 2,
    });
    expect(barrioComparison({ ...subject, barrio: null }, peers)).toEqual({
      status: "no_barrio",
    });
    // Con dos en el barrio y uno al lado, la zona alcanza y lo dice.
    const nextDoor = avmUnit("remax-ar.z", {
      barrio: "general-paz",
      usdPerM2: 3000,
    });
    expect(
      barrioComparison(
        subject,
        [subject, ...peers.slice(0, 2), nextDoor],
        new Map([["nueva-cordoba", ["general-paz"]]]),
      ),
    ).toEqual({
      status: "compared",
      scope: "zone",
      medianUsdPerM2: 1500,
      n: 3,
      gap: 1200 / 1500 - 1,
    });
  });

  it("filtra por tipo, barrio, precio y foco; un precio activo deja afuera lo que no tiene", () => {
    const reading = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5, {
          unit: { priceUsd: 80_000 },
          history: { priceCutCount: 1, priceCutTotal: "0.05" },
        }),
        ranked("remax-ar.b", 60, {
          unit: { priceUsd: 150_000, barrio: "centro" },
        }),
        {
          key: "remax-ar.x",
          unitKey: "remax-ar.x",
          history: history({ currentPrice: null }),
          staleness: UNDECIDED,
          valuation: { status: "excluded", reason: "no_price" },
        },
      ],
      now: NOW,
      baseline: null,
    });
    const all = filterOpportunities(reading, NO_FILTER);
    expect(all.ranked).toHaveLength(2);
    expect(all.unranked).toHaveLength(1);
    expect(all.summary).toEqual({
      belowP25: 1,
      verdicts: { passes: 0, almost: 0, no: 0, none: 2 },
      sinceVisit: 0,
      alerts: { price_cut: 1, stale: 0, new_below_p25: 0, relist: 0 },
    });

    const priced = filterOpportunities(reading, {
      ...NO_FILTER,
      minUsd: 100_000,
    });
    expect(priced.ranked.map((item) => item.key)).toEqual(["remax-ar.b"]);
    expect(priced.unranked).toEqual([]);

    const barrio = filterOpportunities(reading, {
      ...NO_FILTER,
      barrio: "nueva-cordoba",
    });
    expect(barrio.ranked.map((item) => item.key)).toEqual(["remax-ar.a"]);

    const focused = filterOpportunities(reading, {
      ...NO_FILTER,
      focus: "price_cut",
    });
    expect(focused.ranked.map((item) => item.key)).toEqual(["remax-ar.a"]);
    // Los conteos no dependen del foco: son los de las fichas de arriba.
    expect(focused.summary).toEqual(all.summary);

    expect(
      filterOpportunities(reading, { ...NO_FILTER, focus: "below_p25" }).ranked,
    ).toHaveLength(1);
    expect(
      filterOpportunities(reading, { ...NO_FILTER, propertyType: "house" })
        .ranked,
    ).toEqual([]);
  });
});

describe("matchesListingScope (lista, mapa y casos)", () => {
  const scope = {
    propertyType: "house" as const,
    barrio: "alberdi",
    minUsd: 50_000,
    maxUsd: 120_000,
  };
  const row = (priceUsd: number | null, barrio: string | null = "alberdi") => ({
    propertyType: "house" as const,
    barrio,
    priceUsd,
  });

  it("filtra por tipo, barrio y rango, bordes incluidos", () => {
    expect(matchesListingScope(row(50_000), scope)).toBe(true);
    expect(matchesListingScope(row(120_000), scope)).toBe(true);
    expect(matchesListingScope(row(49_999), scope)).toBe(false);
    expect(matchesListingScope(row(80_000, "centro"), scope)).toBe(false);
    expect(
      matchesListingScope({ ...row(80_000), propertyType: "apartment" }, scope),
    ).toBe(false);
  });

  it("sin precio en dólares queda afuera de un rango, nunca vale cero", () => {
    expect(matchesListingScope(row(null), scope)).toBe(false);
    expect(
      matchesListingScope(row(null), {
        propertyType: null,
        barrio: null,
        minUsd: null,
        maxUsd: null,
      }),
    ).toBe(true);
  });
});
