import { beforeAll, describe, expect, it } from "vitest";

import { evaluationTodayOf } from "@/modules/real-estate/application/evaluation-today";
import { readPortfolioView } from "@/modules/real-estate/application/portfolio-view";
import { readRecentPriceCuts } from "@/modules/real-estate/application/recent-price-cuts";
import {
  displaysByKey,
  evaluationIndexOf,
  evaluationPayloadOf,
  indexReadingOf,
  opportunityReadingOf,
  passingSinceOf,
} from "@/modules/real-estate/application/real-estate-evaluation";
import { listingMapOf } from "@/modules/real-estate/application/listing-map";
import {
  indexBestUse,
  leanBestUse,
  packBestUse,
  unpackBestUse,
} from "@/modules/real-estate/domain/best-use";
import {
  filterOpportunities,
  NO_FILTER,
  OPPORTUNITY_SORT_KEYS,
  opportunityVerdict,
  sortOpportunities,
  type OpportunityFilter,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { FIRST_THESIS_PROPOSAL } from "@/modules/real-estate/domain/real-estate-thesis";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";

import {
  assistantRowsOf,
  findProperty,
  PROPERTY_ROW_FIELDS,
  propertyRecord,
  propertyRows,
  readableAssistantRows,
} from "@/modules/owner-mcp/application/properties-dataset";

import {
  SYNTHETIC_BARRIO_KEYS,
  syntheticProperties,
} from "./synthetic-properties";

const NOW = "2026-12-01T12:00:00.000Z";

let houses: Awaited<ReturnType<typeof syntheticProperties>>;

beforeAll(async () => {
  houses = await syntheticProperties(NOW);
});

function payload() {
  return evaluationPayloadOf({
    evaluatedAt: NOW,
    market: houses.market,
    locations: houses.locations,
    opportunities: houses.opportunities(),
    directives: {},
    today: evaluationTodayOf({
      market: houses.market,
      theses: [],
      portfolio: readPortfolioView({ ...houses, portfolio: new Map() }),
      recentCuts: readRecentPriceCuts(houses),
    }),
    previous: new Map(),
  });
}

describe("real-estate-evaluation-1.0.0 sobre el portal sintético", () => {
  it("la lista leída de la corrida es la lista viva: orden, veredicto, negocio y margen", () => {
    const live = houses.opportunities();
    // Ida y vuelta por JSON, como la guarda `jsonb`.
    const stored = JSON.parse(JSON.stringify(payload()));
    const read = opportunityReadingOf(stored, null);
    const shape = (reading: typeof live) =>
      [...reading.ranked, ...reading.unranked].map((item) => ({
        key: item.key,
        verdict: opportunityVerdict(item),
        kind: item.bestUse?.best?.kind ?? null,
        margin: item.bestUse?.best?.margin ?? null,
        percentile: item.status === "ranked" ? item.percentile : null,
      }));
    expect(read.ranked.length).toBeGreaterThan(0);
    expect(shape(read)).toEqual(shape(live));
    expect(read.staleGap).toEqual(live.staleGap);
  });

  it("las marcas de «desde tu visita» se calculan al leer, con la visita del que mira", () => {
    const stored = payload();
    const none = opportunityReadingOf(stored, null);
    const late = opportunityReadingOf(stored, "2026-11-01T00:00:00.000Z");
    expect(none.ranked.every((item) => item.sinceVisit.length === 0)).toBe(
      true,
    );
    expect(
      late.ranked.some((item) => item.sinceVisit.length > 0) ||
        late.unranked.some((item) => item.sinceVisit.length > 0),
    ).toBe(true);
  });

  it("guarda el mejor uso sin escenarios y lo rearma igual al desempacarlo", () => {
    const [first] = houses
      .opportunities()
      .ranked.filter((item) => item.bestUse !== null);
    const lean = leanBestUse(first!.bestUse!);
    expect(JSON.stringify(lean)).not.toContain('"scenarios"');
    expect(unpackBestUse(packBestUse(lean))).toEqual(lean);
  });

  it("cada casa lleva lo que la tarjeta y el mapa muestran", () => {
    const stored = payload();
    const displays = displaysByKey(stored);
    for (const unit of stored.units) {
      const display = displays.get(unit.opportunity.key);
      expect(display?.members[0]).toBe(unit.opportunity.key);
    }
    expect(stored.summary.listingCount).toBe(houses.market.listings.size);
    expect(stored.summary.barrios.length).toBeGreaterThan(0);
  });
});

describe("real-estate-evaluation-1.2.0: el índice de la lista y el mapa", () => {
  const BASELINE = "2026-11-01T00:00:00.000Z";
  const filters: readonly OpportunityFilter[] = [
    NO_FILTER,
    { ...NO_FILTER, reading: "rent" },
    { ...NO_FILTER, focus: "best_use_passes" },
    { ...NO_FILTER, focus: "best_use_almost" },
    { ...NO_FILTER, focus: "since_visit" },
    { ...NO_FILTER, focus: "all" },
    { ...NO_FILTER, business: "flip" },
    { ...NO_FILTER, business: "develop" },
    { ...NO_FILTER, propertyType: "house" },
    { ...NO_FILTER, barrios: [SYNTHETIC_BARRIO_KEYS[0]!] },
    { ...NO_FILTER, minUsd: 50_000, maxUsd: 150_000 },
    { ...NO_FILTER, locationTier: "high" },
    { ...NO_FILTER, portal: "remax-ar" },
    { ...NO_FILTER, minBedrooms: 2, minAreaM2: 50 },
    { ...NO_FILTER, focus: "attention" },
  ];

  it("filtra, cuenta, ordena y da el veredicto igual que las filas enteras", () => {
    // Ida y vuelta por JSON, como lo guarda la columna.
    const stored = JSON.parse(JSON.stringify(payload()));
    const index = JSON.parse(JSON.stringify(evaluationIndexOf(stored.units)));
    for (const baseline of [null, BASELINE]) {
      const lean = indexReadingOf(index, baseline, NOW);
      // Las novedades y los rasgos salen sólo del índice.
      const marks = new Map(
        [...lean.ranked, ...lean.unranked].map((item) => [
          item.key,
          { recent: item.recent, traits: item.traits },
        ]),
      );
      const rows = opportunityReadingOf(stored, baseline);
      const full = {
        ranked: rows.ranked.map((item) => ({
          ...item,
          ...marks.get(item.key),
        })),
        unranked: rows.unranked.map((item) => ({
          ...item,
          ...marks.get(item.key),
        })),
      };
      for (const filter of filters)
        for (const includeReview of [false, true]) {
          const a = filterOpportunities(full, filter, { includeReview });
          const b = filterOpportunities(lean, filter, { includeReview });
          expect(b.summary).toEqual(a.summary);
          expect(b.hiddenReview).toBe(a.hiddenReview);
          expect(b.unranked.map((item) => item.key)).toEqual(
            a.unranked.map((item) => item.key),
          );
          expect(b.ranked.map(opportunityVerdict)).toEqual(
            a.ranked.map(opportunityVerdict),
          );
          for (const key of OPPORTUNITY_SORT_KEYS)
            for (const direction of ["asc", "desc"] as const)
              expect(
                sortOpportunities(b.ranked, { key, direction }).map(
                  (item) => item.key,
                ),
              ).toEqual(
                sortOpportunities(a.ranked, { key, direction }).map(
                  (item) => item.key,
                ),
              );
        }
    }
  });

  it("dibuja el mismo mapa", () => {
    const stored = JSON.parse(JSON.stringify(payload()));
    const index = evaluationIndexOf(stored.units);
    const displays = displaysByKey(stored);
    const entries = new Map(
      index.entries.map((entry) => [entry.opportunity.key, entry]),
    );
    const full = opportunityReadingOf(stored, null);
    const lean = indexReadingOf(index, null, NOW);
    const fromFull = listingMapOf({
      opportunities: [...full.ranked, ...full.unranked],
      placementOf: (key) => displays.get(key)!.placement,
      addressOf: (key) => displays.get(key)!.address,
      membersOf: (key) => displays.get(key)!.members,
      stages: new Map(),
    });
    const fromIndex = listingMapOf({
      opportunities: [...lean.ranked, ...lean.unranked],
      placementOf: (key) => entries.get(key)!.placement,
      addressOf: (key) => entries.get(key)!.address,
      membersOf: (key) => entries.get(key)!.members ?? [key],
      stages: new Map(),
    });
    const shape = (map: typeof fromFull) => ({
      ...map,
      points: map.points.map(({ bestUse, ...point }) => ({
        ...point,
        bestUse: bestUse === null ? null : indexBestUse(bestUse),
      })),
    });
    expect(fromIndex.points.length).toBeGreaterThan(0);
    expect(shape(fromIndex)).toEqual(shape(fromFull));
  });

  it("pesa una fracción de las filas enteras", () => {
    const stored = payload();
    const index = JSON.stringify(evaluationIndexOf(stored.units));
    expect(index).not.toContain('"scenarios"');
    expect(index.length).toBeLessThan(JSON.stringify(stored.units).length / 2);
  });
});

describe("real-estate-evaluation-1.3.0: las filas de properties", () => {
  it("las filas guardadas son las del modelo vivo, y una casa sola da el mismo registro", async () => {
    const stored = JSON.parse(JSON.stringify(payload()));
    const rows = JSON.parse(JSON.stringify(assistantRowsOf(stored)));
    expect(readableAssistantRows(rows)).toBe(true);
    expect(rows.rows).toEqual(propertyRows(houses.model));

    const [unit] = stored.units;
    const alone = {
      now: houses.model.now,
      opportunities: opportunityReadingOf(
        { summary: stored.summary, units: [unit] },
        null,
      ),
      displayOf: (key: string) =>
        key === unit.opportunity.key ? unit.display : null,
      parameters: houses.model.parameters,
    };
    const key = unit.opportunity.key;
    for (const view of ["summary", "full", "evidence"] as const)
      expect(
        propertyRecord(alone, findProperty(alone, key)!, view, []),
      ).toEqual(
        propertyRecord(
          houses.model,
          findProperty(houses.model, key)!,
          view,
          [],
        ),
      );
  });

  it("no lee filas de otra forma", () => {
    expect(
      readableAssistantRows({ fields: PROPERTY_ROW_FIELDS.slice(1), rows: [] }),
    ).toBe(false);
  });
});

describe("passingSinceOf", () => {
  it("conserva el inicio mientras pasa, lo fija al empezar y lo borra al dejar de pasar", () => {
    const before = "2026-12-10T00:00:00.000Z";
    expect(
      passingSinceOf(
        { verdict: "passes", passingSince: before },
        "passes",
        NOW,
      ),
    ).toBe(before);
    expect(
      passingSinceOf({ verdict: "almost", passingSince: null }, "passes", NOW),
    ).toBe(NOW);
    expect(passingSinceOf(undefined, "passes", NOW)).toBe(NOW);
    expect(
      passingSinceOf({ verdict: "passes", passingSince: before }, "no", NOW),
    ).toBeNull();
  });
});

describe("evaluationTodayOf", () => {
  it("guarda las tesis sin escenarios y sólo las casas que nombra", () => {
    const theses = readThesesToday({
      ...houses,
      neighbors: new Map(),
      portfolio: new Map(),
      parameters: dealParameters(NO_SETTINGS),
      theses: (["best_use", "livein"] as const).map((dealKind, index) => ({
        ...FIRST_THESIS_PROPOSAL,
        dealKind,
        barrios: [...SYNTHETIC_BARRIO_KEYS],
        propertyTypes: ["house", "ph", "apartment", "land"],
        almostWithin: 0.5,
        thesisId: `synthetic-${index}`,
        revision: 0,
        recordedAt: NOW,
      })),
    });
    const today = evaluationTodayOf({
      market: houses.market,
      theses,
      portfolio: readPortfolioView({ ...houses, portfolio: new Map() }),
      recentCuts: readRecentPriceCuts(houses),
    });
    const [business, home] = today.theses;
    const rows = [
      ...business!.today.passes,
      ...business!.today.almost,
      ...business!.today.nearest,
    ];
    expect(rows.length).toBeGreaterThan(0);
    expect(home!.homes?.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(today)).not.toContain('"scenarios"');
    // La lectura sin escenarios dice lo mismo que la viva.
    const live = theses[0]!.today.passes.map((row) => row.stress.closing);
    expect(business!.today.passes.map((row) => row.stress.closing)).toEqual(
      live,
    );
    const named = new Set([
      ...rows.map((row) => row.key),
      ...home!.homes!.rows.map((row) => row.key),
      ...today.recentCuts.map((row) => row.key),
    ]);
    expect(new Set(Object.keys(today.listings))).toEqual(named);
    expect(new Set(Object.keys(today.cuts))).toEqual(
      new Set(rows.map((row) => row.unitKey)),
    );
  });
});
