import { beforeAll, describe, expect, it } from "vitest";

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

import { syntheticProperties } from "./synthetic-properties";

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
