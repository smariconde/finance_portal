import { beforeAll, describe, expect, it } from "vitest";

import { evaluationTodayOf } from "@/modules/real-estate/application/evaluation-today";
import { readPortfolioView } from "@/modules/real-estate/application/portfolio-view";
import { readRecentPriceCuts } from "@/modules/real-estate/application/recent-price-cuts";
import {
  displaysByKey,
  evaluationPayloadOf,
  opportunityReadingOf,
  passingSinceOf,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  leanBestUse,
  packBestUse,
  unpackBestUse,
} from "@/modules/real-estate/domain/best-use";
import { opportunityVerdict } from "@/modules/real-estate/domain/opportunity-ranking";

import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { FIRST_THESIS_PROPOSAL } from "@/modules/real-estate/domain/real-estate-thesis";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";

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
