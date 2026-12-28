import { describe, expect, it } from "vitest";

import type { BestUse, BestUseOption } from "./best-use";
import type { PriceCut } from "./listing-price-history";
import {
  bandZone,
  barrioComparison,
  filterOpportunities,
  NO_FILTER,
  rankOpportunities,
  sortOpportunities,
  recentMarks,
  type ListingTraits,
  type OpportunityFilter,
} from "./opportunity-ranking";
import {
  avmUnit,
  history,
  NOW,
  ranked,
  UNDECIDED,
} from "./opportunity-ranking.fixture";

const CUT: PriceCut = {
  from: { amount: "110000", currency: "USD" },
  to: { amount: "100000", currency: "USD" },
  fraction: "0.0909",
  at: "2026-11-29T10:00:00.000Z",
};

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
            version: "deal-stress-4.0.0" as const,
            kind,
            priceUsd: 100_000,
            scenarios: [],
            scenarioCount: 0,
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

describe("opportunity-ranking-1.11.0", () => {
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
    expect(result.version).toBe("opportunity-ranking-1.11.0");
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
    // Los pares van al lado: cuatro no alcanzan para una cifra.
    expect(result.ranked[0].zonePairs).toEqual({ status: "too_few", n: 4 });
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
    // `1.7.0`: lo que está en «Revisar» va después de lo demás.
    expect(
      result.ranked.map((item) => [
        item.key,
        item.farBelowBand,
        item.quality.reasons,
      ]),
    ).toEqual([
      ["remax-ar.edge", false, []],
      ["remax-ar.far", true, ["far_below_band"]],
    ]);
    // Fuera de la lista y de los conteos salvo que se pida.
    const hidden = filterOpportunities(result, NO_FILTER);
    expect(hidden.ranked.map((item) => item.key)).toEqual(["remax-ar.edge"]);
    expect(hidden.hiddenReview).toBe(1);
    expect(hidden.summary.verdicts.review).toBe(1);
    expect(hidden.summary.review.far_below_band).toBe(1);
    const shown = filterOpportunities(result, NO_FILTER, {
      includeReview: true,
    });
    expect(shown.ranked.map((item) => item.key)).toEqual([
      "remax-ar.edge",
      "remax-ar.far",
    ]);
    expect(shown.hiddenReview).toBe(0);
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
      "remax-ar.deep": ["appeared"],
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

  it("lo que sólo espera su ficha se cuenta aparte de «Revisar» (`F15-22`)", () => {
    const unsized = (key: string, detailSeen: boolean) => ({
      key,
      unitKey: key,
      history: history(),
      staleness: UNDECIDED,
      signals: {
        surfaces: "missing" as const,
        wholeParcel: false,
        ifFullWorks: null,
      },
      valuation: {
        status: "excluded" as const,
        reason: "no_area" as const,
        unsized: {
          key,
          propertyType: "apartment" as const,
          priceUsd: 45_000,
          bedrooms: 1,
          barrio: "nueva-cordoba",
          detailSeen,
        },
      },
    });
    const reading = rankOpportunities({
      candidates: [
        ...[1, 2, 3, 4, 5].map((n) => ranked(`remax-ar.${n}`, 50)),
        unsized("lavoz-clasificados.a", false),
        unsized("lavoz-clasificados.b", true),
      ],
      now: NOW,
      baseline: null,
    });
    const pending = reading.unranked.find(
      (item) => item.key === "lavoz-clasificados.a",
    );
    expect(pending).toMatchObject({
      priceUsd: 45_000,
      barrio: "nueva-cordoba",
      pendingDetail: { medianUsd: 90_000, peers: 5, gap: -0.5 },
    });

    const all = filterOpportunities(reading, NO_FILTER);
    // La que ya tiene la ficha y sigue sin superficie sí es para revisar.
    expect(all.summary).toMatchObject({
      verdicts: { review: 1 },
      detailPending: 1,
    });
    expect(all.hiddenReview).toBe(1);
    expect(all.unranked).toEqual([]);

    const listed = filterOpportunities(reading, {
      ...NO_FILTER,
      maxUsd: 50_000,
      focus: "detail_pending",
    });
    expect(listed.unranked.map((item) => item.key)).toEqual([
      "lavoz-clasificados.a",
    ]);
    expect(
      filterOpportunities(reading, { ...NO_FILTER, minUsd: 50_000 }).summary
        .detailPending,
    ).toBe(0);
  });

  it("filtra por tipo, barrio, precio y foco; un precio activo deja afuera lo que no tiene", () => {
    const rows = rankOpportunities({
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
    const reading = {
      ranked: rows.ranked.map((item) => ({
        ...item,
        recent: recentMarks({ ...item, passingSince: null }, NOW, null),
      })),
      unranked: rows.unranked,
    };
    const all = filterOpportunities(reading, NO_FILTER);
    expect(all.ranked).toHaveLength(2);
    expect(all.unranked).toHaveLength(1);
    expect(all.summary).toEqual({
      verdicts: { passes: 0, almost: 0, no: 0, none: 3, review: 0 },
      review: {
        far_below_band: 0,
        bottom_percentile_unseen: 0,
        surfaces_incoherent: 0,
        area_missing: 0,
        below_land_value: 0,
      },
      sinceVisit: 0,
      stale: 0,
      recent: { passing: 0, price_cut: 1, appeared: 0 },
      attention: 0,
      detailPending: 0,
    });

    const priced = filterOpportunities(reading, {
      ...NO_FILTER,
      minUsd: 100_000,
    });
    expect(priced.ranked.map((item) => item.key)).toEqual(["remax-ar.b"]);
    expect(priced.unranked).toEqual([]);

    const barrio = filterOpportunities(reading, {
      ...NO_FILTER,
      barrios: ["nueva-cordoba"],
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

describe("novedades y rasgos (`F15-21`)", () => {
  const SWEPT = "2026-11-01T00:00:00.000Z";
  const quiet = {
    firstSeenAt: "2026-11-02T00:00:00.000Z",
    lastPriceCut: null,
    passingSince: null,
  };

  it("una novedad dura siete días, con el borde adentro", () => {
    expect(recentMarks(quiet, NOW, SWEPT)).toEqual([]);
    expect(
      recentMarks(
        { ...quiet, passingSince: "2026-11-23T12:00:00.000Z" },
        NOW,
        SWEPT,
      ),
    ).toEqual([{ kind: "passing", at: "2026-11-23T12:00:00.000Z" }]);
    expect(
      recentMarks(
        { ...quiet, passingSince: "2026-11-23T11:59:59.000Z" },
        NOW,
        SWEPT,
      ),
    ).toEqual([]);
  });

  it("lo que el portal ya tenía el primer día de barrido no apareció", () => {
    const seen = { ...quiet, firstSeenAt: "2026-11-28T10:00:00.000Z" };
    expect(recentMarks(seen, NOW, SWEPT)).toHaveLength(1);
    expect(recentMarks(seen, NOW, "2026-11-28T09:00:00.000Z")).toEqual([]);
  });

  it("filtra por portal, dueño, dormitorios, superficie y varios barrios; sin el dato, afuera", () => {
    const base = rankOpportunities({
      candidates: [
        ranked("remax-ar.a", 5),
        ranked("lavoz-clasificados.b", 60, { unit: { barrio: "centro" } }),
        ranked("remax-ar.c", 60, { unit: { barrio: "alberdi" } }),
      ],
      now: NOW,
      baseline: null,
    });
    const traits: Record<string, ListingTraits> = {
      "remax-ar.a": {
        portals: ["remax-ar", "lavoz-clasificados"],
        ownerDirect: false,
        bedrooms: null,
        areaM2: 60,
        passingSince: null,
      },
      "lavoz-clasificados.b": {
        portals: ["lavoz-clasificados"],
        ownerDirect: true,
        bedrooms: 3,
        areaM2: 120,
        passingSince: null,
      },
    };
    const reading = {
      ranked: base.ranked.map((item) => ({
        ...item,
        traits: traits[item.key],
      })),
      unranked: [],
    };
    const keys = (filter: Partial<OpportunityFilter>) =>
      filterOpportunities(reading, { ...NO_FILTER, ...filter })
        .ranked.map((item) => item.key)
        .sort();
    expect(keys({ portal: "lavoz-clasificados" })).toEqual([
      "lavoz-clasificados.b",
      "remax-ar.a",
    ]);
    expect(keys({ ownerDirect: true })).toEqual(["lavoz-clasificados.b"]);
    expect(keys({ minBedrooms: 1 })).toEqual(["lavoz-clasificados.b"]);
    expect(keys({ maxAreaM2: 100 })).toEqual(["remax-ar.a"]);
    expect(keys({ barrios: ["centro", "alberdi"] })).toEqual([
      "lavoz-clasificados.b",
      "remax-ar.c",
    ]);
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
      review: 0,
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
      review: 0,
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
      review: 0,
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
