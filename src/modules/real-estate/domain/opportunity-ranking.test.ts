import { describe, expect, it } from "vitest";

import type { AvmUnit, AvmUnitReading } from "./avm-comparable";
import type { BestUse, BestUseOption } from "./best-use";
import type { PriceCut, Staleness, UnitHistory } from "./listing-price-history";
import {
  bandZone,
  barrioComparison,
  filterOpportunities,
  NO_FILTER,
  rankOpportunities,
  sortOpportunities,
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

const CUT: PriceCut = {
  from: { amount: "110000", currency: "USD" },
  to: { amount: "100000", currency: "USD" },
  fraction: "0.0909",
  at: "2026-11-29T10:00:00.000Z",
};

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
function bestUseOf(
  margin: number | null,
  kind: BestUseOption["kind"] = "flip",
): BestUse {
  const option =
    margin === null
      ? null
      : {
          kind,
          margin,
          stress: {
            status: "computed" as const,
            version: "deal-stress-3.1.0" as const,
            kind,
            priceUsd: 100_000,
            scenarios: [],
            closing: margin >= 0 ? 1 : 0,
            strict: {
              value: "p50" as const,
              worksFactor: 1.25,
              maxPurchaseUsd: 100_000 * (1 + margin),
              closes: margin >= 0,
              strict: true,
            },
            passes: margin >= 0,
            requiredDropUsd: Math.max(0, -margin * 100_000),
            requiredDrop: Math.max(0, -margin),
            almostWithin: 0.15,
            // Con 5 % pasa justo: lo que sobra o falta se lo lleva la renta.
            rentYield: kind === "rent" ? 0.05 * (1 + margin) : null,
          },
        };
  return {
    version: "best-use-2.0.0",
    best: option,
    second: null,
    options: option === null ? [] : [option],
    discarded:
      option === null ? [{ kind: "flip", reason: "not_applicable" }] : [],
    rent: null,
  };
}

describe("opportunity-ranking-1.6.0", () => {
  it("ordena por el margen del mejor uso y deja lo que no tiene negocio al final, por percentil", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5, { bestUse: bestUseOf(null) }),
        ranked("remax-ar.b", 90, { bestUse: bestUseOf(-0.3) }),
        ranked("remax-ar.c", 40, { bestUse: bestUseOf(0.12, "develop") }),
        ranked("remax-ar.d", 2),
        ranked("remax-ar.e", 60, { bestUse: bestUseOf(-0.3) }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(result.version).toBe("opportunity-ranking-1.6.0");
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
        ranked("remax-ar.a", 5, { bestUse: bestUseOf(0.05) }),
        ranked("remax-ar.b", 50, { bestUse: bestUseOf(0) }),
        ranked("remax-ar.c", 70, { bestUse: bestUseOf(-0.01) }),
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
            lastPriceCut: CUT,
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
      { kind: "price_cut", cut: CUT },
      { kind: "stale", daysListed: 29, p75Days: 20 },
      { kind: "new", firstSeenAt: "2026-11-28T00:00:00.000Z" },
      { kind: "relist", count: 1 },
    ]);
    expect(result.ranked[0].lastPriceCut).toEqual(CUT);
    expect(result.staleGap).toBeNull();
  });

  it("nuevo pide un alta acotada a siete días, pida lo que pida", () => {
    const result = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 40, { history: { daysListedAtMost: 7 } }),
        // Visto hace poco pero sin cota del alta: un aviso viejo encontrado
        // en una página profunda no es nuevo.
        ranked("remax-ar.b", 5, {
          unit: { priceUsd: 80_000 },
          history: { firstSeenAt: "2026-11-28T00:00:00.000Z" },
        }),
        ranked("remax-ar.c", 5, { history: { daysListedAtMost: 8 } }),
      ],
      now: NOW,
      baseline: null,
    });
    expect(
      result.ranked
        .filter((item) => item.alerts.some((alert) => alert.kind === "new"))
        .map((item) => item.key),
    ).toEqual(["remax-ar.a"]);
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
          history: { lastPriceCut: CUT },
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
      verdicts: { passes: 0, almost: 0, no: 0, none: 2 },
      sinceVisit: 0,
      alerts: { price_cut: 1, stale: 0, new: 0, relist: 0 },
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
      filterOpportunities(reading, { ...NO_FILTER, focus: "all" }).ranked,
    ).toHaveLength(2);
    expect(
      filterOpportunities(reading, { ...NO_FILTER, propertyType: "house" })
        .ranked,
    ).toEqual([]);
  });
});

describe("un solo negocio y el orden (`F13-31`)", () => {
  const both = (flip: number, develop: number): BestUse => {
    const options = [
      bestUseOf(flip).best!,
      bestUseOf(develop, "develop").best!,
    ].sort((a, b) => b.margin - a.margin);
    return {
      ...bestUseOf(flip),
      best: options[0],
      second: options[1],
      options,
      discarded: [],
    };
  };
  const reading = rankOpportunities({
    candidates: [
      ranked("remax-ar.a", 50, { bestUse: both(0.1, -0.05) }),
      ranked("remax-ar.b", 50, {
        unit: { priceUsd: 70_000, usdPerM2: 900 },
        bestUse: bestUseOf(0.3),
        history: { lastPriceCut: CUT, daysListed: 5 },
      }),
      ranked("remax-ar.c", 50, { bestUse: bestUseOf(null) }),
    ],
    now: NOW,
    baseline: null,
  });
  const keys = (items: readonly { readonly key: string }[]) =>
    items.map((item) => item.key.slice(-1)).join("");

  it("deja cada casa con ese negocio y cuenta los veredictos con él", () => {
    const view = filterOpportunities(reading, {
      ...NO_FILTER,
      business: "develop",
    });
    expect(keys(view.ranked)).toBe("a");
    expect(view.ranked[0].bestUse?.best).toMatchObject({
      kind: "develop",
      margin: -0.05,
    });
    expect(view.ranked[0].bestUse?.options).toHaveLength(1);
    expect(view.summary.verdicts).toEqual({
      passes: 0,
      almost: 1,
      no: 0,
      none: 0,
    });
  });

  it("ordena por cada cifra y deja lo que falta al final", () => {
    expect(keys(reading.ranked)).toBe("bac");
    const sorted = (key: Parameters<typeof sortOpportunities>[1]["key"]) =>
      (["asc", "desc"] as const).map((direction) =>
        keys(sortOpportunities(reading.ranked, { key, direction })),
      );
    // Sin negocio, sin baja: al final en los dos sentidos.
    expect(sorted("margen")).toEqual(["abc", "bac"]);
    expect(sorted("cierra")).toEqual(["abc", "bac"]);
    expect(sorted("baja")).toEqual(["bac", "bac"]);
    expect(sorted("fecha")).toEqual(["bac", "bac"]);
    expect(sorted("precio")).toEqual(["bac", "acb"]);
    expect(sorted("m2")).toEqual(["bac", "acb"]);
    expect(sorted("parecidos")).toEqual(["bac", "acb"]);
    expect(sorted("dias")).toEqual(["bac", "acb"]);
  });
});

describe("negocios y renta (`F13-32`)", () => {
  const use = (business: number | null, rent: number | null): BestUse => ({
    ...bestUseOf(business),
    rent: rent === null ? null : bestUseOf(rent, "rent").best,
  });
  const reading = rankOpportunities({
    candidates: [
      ranked("remax-ar.a", 50, { bestUse: use(0.1, -0.1) }),
      ranked("remax-ar.b", 50, { bestUse: use(null, 0.6) }),
      ranked("remax-ar.c", 50, { bestUse: use(0.05, 0.2) }),
      ranked("remax-ar.d", 50, { bestUse: use(-0.4, null) }),
    ],
    now: NOW,
    baseline: null,
  });
  const keys = (items: readonly { readonly key: string }[]) =>
    items.map((item) => item.key.slice(-1)).join("");

  it("una renta alta no mueve la lista de negocios", () => {
    expect(keys(reading.ranked)).toBe("acdb");
    expect(filterOpportunities(reading, NO_FILTER).summary.verdicts).toEqual({
      passes: 2,
      almost: 0,
      no: 1,
      none: 1,
    });
  });

  it("Renta lista lo que se puede alquilar, con su propio veredicto y por lo que rinde", () => {
    const view = filterOpportunities(reading, {
      ...NO_FILTER,
      reading: "rent",
    });
    expect(view.summary.verdicts).toEqual({
      passes: 2,
      almost: 1,
      no: 0,
      none: 0,
    });
    expect(
      keys(sortOpportunities(view.ranked, { key: "renta", direction: "desc" })),
    ).toBe("bca");
    expect(
      view.ranked.every((item) => item.bestUse?.best?.kind === "rent"),
    ).toBe(true);
    expect(
      keys(
        filterOpportunities(reading, {
          ...NO_FILTER,
          reading: "rent",
          focus: "best_use_almost",
        }).ranked,
      ),
    ).toBe("a");
  });

  it("en Negocios también se ordena por renta, con lo que no la tiene al final", () => {
    expect(
      keys(
        sortOpportunities(reading.ranked, { key: "renta", direction: "asc" }),
      ),
    ).toBe("acbd");
  });
});
