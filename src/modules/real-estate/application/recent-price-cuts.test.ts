import { describe, expect, it } from "vitest";

import { readRecentPriceCuts } from "./recent-price-cuts";

type Input = Parameters<typeof readRecentPriceCuts>[0];

const NOW = "2026-12-08T12:00:00.000Z";

const cut = (fraction: string, at: string) => ({
  from: { amount: "100000", currency: "USD" },
  to: { amount: "90000", currency: "USD" },
  fraction,
  at,
});

function input(
  units: Record<
    string,
    { cut: ReturnType<typeof cut> | null; excluded?: string; priceUsd?: number }
  >,
): Input {
  const entries = Object.entries(units);
  const valued = entries.filter(([, unit]) => unit.priceUsd !== undefined);
  return {
    now: NOW,
    market: {
      units: { members: new Map(entries.map(([key]) => [key, [key]])) },
      histories: new Map(
        entries.map(([key, unit]) => [
          key,
          { lastPriceCut: unit.cut, propertyType: "house" },
        ]),
      ),
    },
    valuation: {
      excludedUnits: new Map(
        entries.flatMap(([key, unit]) =>
          unit.excluded === undefined ? [] : [[key, unit.excluded]],
        ),
      ),
      units: new Map(
        valued.map(([key, unit]) => [
          key,
          { key, propertyType: "house", priceUsd: unit.priceUsd },
        ]),
      ),
      segments: new Map([
        [
          "house",
          {
            status: "published",
            units: new Map(
              valued.map(([key]) => [
                key,
                { bandTotal: { p25: 80_000, p50: 100_000, p75: 120_000 } },
              ]),
            ),
          },
        ],
      ]),
    },
  } as unknown as Input;
}

describe("readRecentPriceCuts", () => {
  it("trae lo que bajó en siete días, de la baja más grande a la más chica", () => {
    const cuts = readRecentPriceCuts(
      input({
        a: { cut: cut("0.05", "2026-12-07T10:00:00.000Z"), priceUsd: 90_000 },
        b: { cut: cut("0.12", "2026-12-02T10:00:00.000Z") },
        old: { cut: cut("0.3", "2026-11-30T10:00:00.000Z") },
        none: { cut: null },
      }),
    );
    expect(cuts.map((row) => row.key)).toEqual(["b", "a"]);
    expect(cuts[0].cut.fraction).toBe("0.12");
  });

  it("deja afuera alquileres, bajas y precios a revisar", () => {
    const at = "2026-12-07T10:00:00.000Z";
    expect(
      readRecentPriceCuts(
        input({
          rent: { cut: cut("0.1", at), excluded: "not_for_sale" },
          gone: { cut: cut("0.1", at), excluded: "not_active" },
          typo: { cut: cut("0.9", at), priceUsd: 39_999 },
          edge: { cut: cut("0.6", at), priceUsd: 40_000 },
          noArea: { cut: cut("0.1", at), excluded: "no_area" },
        }),
      ).map((row) => row.key),
    ).toEqual(["edge", "noArea"]);
  });
});
