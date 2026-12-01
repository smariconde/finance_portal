import { describe, expect, it } from "vitest";

import { parseListingCapture } from "../domain/listing-capture";
import type { PortfolioEntry } from "../domain/listing-portfolio";
import { createInMemoryListingStore } from "../infrastructure/in-memory-listing-store";
import {
  PRICE_CUTS_TWICE,
  REPUBLICATION,
} from "../infrastructure/synthetic-listings";
import { loadListingMarket } from "./listing-market";
import { readPortfolioView } from "./portfolio-view";

const NOW = "2026-11-30T12:00:00.000Z";
const CUTS = "zonaprop.SYN-ZP-90210";

async function marketWith(captures: readonly unknown[]) {
  const store = createInMemoryListingStore();
  for (const raw of captures) {
    const parsed = parseListingCapture(raw);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.rejection));
    await store.applyCapture(parsed.capture, parsed.capture.capturedAt);
  }
  return loadListingMarket(store, NOW);
}

const stage = (
  sequence: number,
  value: "following" | "discarded" | "negotiating",
  recordedAt: string,
): PortfolioEntry => ({ sequence, recordedAt, kind: "stage", stage: value });

describe("portfolio-view-1.0.0", () => {
  it("nombra el precio movido desde que lo sigo, no desde que se publicó", async () => {
    const market = await marketWith([
      ...PRICE_CUTS_TWICE.captures,
      PRICE_CUTS_TWICE.seenAgain,
    ]);
    // Lo sigue después de la primera baja (115.000), antes de la segunda.
    const view = readPortfolioView({
      portfolio: new Map([
        [CUTS, [stage(1, "following", "2026-10-20T00:00:00.000Z")]],
      ]),
      market,
      valuation: null,
      locations: new Map(),
    });
    expect(view.rows).toHaveLength(1);
    const row = view.rows[0];
    expect(row).toMatchObject({
      stage: "following",
      stageBasis: "chosen",
      active: true,
      price: { amount: "109000", currency: "USD" },
      percentile: null,
      lastVisit: null,
      scope: null,
    });
    expect(row.alerts).toContainEqual(
      expect.objectContaining({
        kind: "price_moved",
        from: "115000",
        to: "109000",
      }),
    );
    const moved = row.alerts.find((alert) => alert.kind === "price_moved");
    if (moved?.kind !== "price_moved") throw new Error("missing");
    expect(moved.fraction).toBeCloseTo(109 / 115 - 1, 12);
    // Visto por última vez el 20: «no visto desde», nunca una baja.
    expect(row.alerts).toContainEqual({
      kind: "not_seen",
      since: "2026-11-20T13:00:00.000Z",
    });
    expect(view.counts.following).toBe(1);
  });

  it("seguido después del último cambio no marca precio movido", async () => {
    const market = await marketWith(PRICE_CUTS_TWICE.captures);
    const view = readPortfolioView({
      portfolio: new Map([
        [CUTS, [stage(1, "following", "2026-11-10T00:00:00.000Z")]],
      ]),
      market,
      valuation: null,
      locations: new Map(),
    });
    expect(
      view.rows[0].alerts.some((alert) => alert.kind === "price_moved"),
    ).toBe(false);
  });

  it("una republicación y un retiro confirmado se nombran", async () => {
    const market = await marketWith([
      REPUBLICATION.original,
      REPUBLICATION.relisted,
    ]);
    const keys = [...market.listings.keys()];
    const view = readPortfolioView({
      portfolio: new Map([
        [keys[0], [stage(1, "following", "2026-01-01T00:00:00.000Z")]],
        [keys[1], [stage(1, "negotiating", NOW)]],
      ]),
      market,
      valuation: null,
      locations: new Map(),
    });
    expect(view.rows.map((row) => row.stage)).toEqual([
      "negotiating",
      "following",
    ]);
    for (const row of view.rows)
      expect(row.alerts).toContainEqual({ kind: "relisted", count: 1 });
  });

  it("un aviso fuera de la cartera o desconocido no es una fila", async () => {
    const market = await marketWith(PRICE_CUTS_TWICE.captures);
    const view = readPortfolioView({
      portfolio: new Map([
        ["remax-ar.nope", [stage(1, "following", NOW)]],
        [CUTS, []],
      ]),
      market,
      valuation: null,
      locations: new Map(),
    });
    expect(view.rows).toEqual([]);
  });

  it("una visita sin etapa elegida pone el aviso en «visité» con su alcance", async () => {
    const market = await marketWith(PRICE_CUTS_TWICE.captures);
    const view = readPortfolioView({
      portfolio: new Map([
        [
          CUTS,
          [
            {
              sequence: 1,
              recordedAt: NOW,
              kind: "visit",
              visitedOn: "2026-11-29",
              humidity: "severe",
              structure: null,
              installations: null,
              orientation: null,
              noise: null,
              chosenScope: null,
              notes: null,
            },
          ],
        ],
      ]),
      market,
      valuation: null,
      locations: new Map(),
    });
    expect(view.rows[0]).toMatchObject({
      stage: "visited",
      stageBasis: "visit",
      lastVisit: { on: "2026-11-29", count: 1 },
      scope: { scope: "full", basis: "visit_rule" },
    });
  });
});
