import { describe, expect, it } from "vitest";

import { parseListingCapture } from "../domain/listing-capture";
import type { LocationReading } from "../domain/listing-location";
import type {
  PortfolioEntry,
  PortfolioStage,
} from "../domain/listing-portfolio";
import {
  FIRST_THESIS_PROPOSAL,
  type Thesis,
} from "../domain/real-estate-thesis";
import { createInMemoryListingStore } from "../infrastructure/in-memory-listing-store";
import { SAME_HOUSE_THREE_AGENCIES } from "../infrastructure/synthetic-listings";
import { loadListingMarket } from "./listing-market";
import { readThesesToday } from "./listing-theses";
import { readListingValuation } from "./listing-valuation";
import { DEFAULT_DEAL_PARAMETERS } from "../domain/deal-settings";

const NOW = "2026-11-30T12:00:00.000Z";
const KEYS = [
  "remax-ar.SYN-RMX-1001",
  "zonaprop.SYN-ZP-55001",
  "argenprop.SYN-AP-777001",
];

async function setup(extra: readonly unknown[] = []) {
  const store = createInMemoryListingStore();
  for (const raw of [...SAME_HOUSE_THREE_AGENCIES.captures, ...extra]) {
    const parsed = parseListingCapture(raw);
    if (!parsed.ok) throw new Error("fixture");
    await store.applyCapture(parsed.capture, parsed.capture.capturedAt);
  }
  const market = await loadListingMarket(store, NOW);
  // Una lectura mínima: el barrio es lo único que la tesis mira de la ubicación.
  const locations = new Map(
    KEYS.map((key) => [
      key,
      {
        precision: "portal_pin",
        point: null,
        barrio: { name: "JUNIORS", barrioKey: "juniors", official: true },
        parcel: { status: "not_located", candidate: null },
        zoning: {
          confidence: "unknown",
          reason: "no_location",
          candidates: [],
        },
      } as unknown as LocationReading,
    ]),
  );
  const valuation = readListingValuation({ market, locations, rates: [] });
  return { market, locations, valuation };
}

const thesis = (overrides: Partial<Thesis> = {}): Thesis => ({
  ...FIRST_THESIS_PROPOSAL,
  thesisId: "00000000-0000-4000-8000-000000000001",
  revision: 1,
  recordedAt: NOW,
  ...overrides,
});

const stage = (
  sequence: number,
  value: PortfolioStage,
  recordedAt: string,
  discardReason: "price" | null = null,
): PortfolioEntry => ({
  sequence,
  recordedAt,
  kind: "stage",
  stage: value,
  discardReason,
});

describe("readThesesToday", () => {
  it("la casa entra una vez en la tesis de su barrio y no en otra; sin banda no tiene caso", async () => {
    const { market, locations, valuation } = await setup();
    const readings = readThesesToday({
      theses: [
        thesis(),
        thesis({
          thesisId: "00000000-0000-4000-8000-000000000002",
          barrios: ["centro"],
        }),
        thesis({
          thesisId: "00000000-0000-4000-8000-000000000003",
          archived: true,
        }),
      ],
      market,
      valuation,
      locations,
      rates: [],
      parameters: DEFAULT_DEAL_PARAMETERS,
      now: NOW,
      neighbors: new Map(),
      portfolio: new Map(),
    });
    expect(readings).toHaveLength(2);
    expect(readings[0].today.counts).toEqual({
      matching: 1,
      beyond: 0,
      unavailable: { case_unavailable: 1 },
      discarded: 0,
      review: 0,
    });
    expect(readings[1].today.counts.matching).toBe(0);
  });

  it("una tesis de «mejor uso» mira el negocio que más deja; sin ninguno, lo cuenta sin caso", async () => {
    const { market, locations, valuation } = await setup();
    const [reading] = readThesesToday({
      theses: [thesis({ dealKind: "best_use" })],
      market,
      valuation,
      locations,
      rates: [],
      parameters: DEFAULT_DEAL_PARAMETERS,
      now: NOW,
      neighbors: new Map(),
      portfolio: new Map(),
    });
    expect(reading.today.counts.unavailable).toEqual({ case_unavailable: 1 });
    expect(reading.today.passes).toEqual([]);
    expect(reading.today.almost).toEqual([]);
  });

  it("un aviso descartado esconde la casa hasta que su precio baja", async () => {
    const portfolio = new Map([
      [
        "argenprop.SYN-AP-777001",
        [stage(1, "discarded", "2026-11-10T00:00:00.000Z", "price")],
      ],
    ]);
    const before = await setup();
    const [hidden] = readThesesToday({
      theses: [thesis()],
      ...before,
      rates: [],
      parameters: DEFAULT_DEAL_PARAMETERS,
      now: NOW,
      neighbors: new Map(),
      portfolio,
    });
    expect(hidden.today.counts.discarded).toBe(1);

    const cheaper = SAME_HOUSE_THREE_AGENCIES.captures[2] as Record<
      string,
      unknown
    >;
    const after = await setup([
      {
        ...cheaper,
        priceAmount: "170000",
        capturedAt: "2026-11-20T12:00:00.000Z",
      },
    ]);
    const [back] = readThesesToday({
      theses: [thesis()],
      ...after,
      rates: [],
      parameters: DEFAULT_DEAL_PARAMETERS,
      now: NOW,
      neighbors: new Map(),
      portfolio,
    });
    expect(back.today.counts.discarded).toBe(0);
    expect(back.today.counts.unavailable).toEqual({ case_unavailable: 1 });
  });

  it("una etapa viva en cualquier aviso de la casa pesa más que un descarte", async () => {
    const { market, locations, valuation } = await setup();
    const [reading] = readThesesToday({
      theses: [thesis()],
      market,
      valuation,
      locations,
      rates: [],
      parameters: DEFAULT_DEAL_PARAMETERS,
      now: NOW,
      neighbors: new Map(),
      portfolio: new Map([
        [
          "argenprop.SYN-AP-777001",
          [stage(1, "discarded", "2026-11-10T00:00:00.000Z")],
        ],
        [
          "remax-ar.SYN-RMX-1001",
          [stage(1, "following", "2026-11-11T00:00:00.000Z")],
        ],
      ]),
    });
    expect(reading.today.counts.discarded).toBe(0);
  });

  it("una tesis de vivir lista la casa aunque no tenga caso, y otra tesis no", async () => {
    const { market, locations, valuation } = await setup();
    const read = (
      overrides: Partial<Thesis>,
      at: ReadonlyMap<string, LocationReading> = locations,
    ) =>
      readThesesToday({
        theses: [thesis(overrides)],
        market,
        valuation,
        locations: at,
        rates: [],
        parameters: DEFAULT_DEAL_PARAMETERS,
        now: NOW,
        neighbors: new Map(),
        portfolio: new Map(),
      })[0].homes;
    const homes = read({})!;
    expect(homes.rows).toHaveLength(1);
    expect(homes.rows[0]).toMatchObject({
      barrio: "juniors",
      barrioBasis: "official",
      percentile: null,
      cost: { status: "unavailable", gaps: ["fx_unavailable"] },
    });
    expect(read({ priceMaxUsd: 1 })!.rows).toEqual([]);
    expect(read({ propertyTypes: ["land"] })!.rows).toEqual([]);
    expect(read({ dealKind: "flip" })).toBeNull();

    // Sin punto, manda el barrio que declara el aviso, marcado.
    const declared = read({ barrios: ["sintetico norte"] }, new Map())!;
    expect(declared.rows.map((row) => row.barrioBasis)).toEqual(["declared"]);
  });
});
