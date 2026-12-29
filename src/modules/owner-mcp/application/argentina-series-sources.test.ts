import { describe, expect, it } from "vitest";

import {
  DASHBOARD_BCRA_VARIABLES,
  loadArgentinaDashboard,
  type ArgentinaDashboardDependencies,
} from "@/modules/argentina-dashboard/application/load-argentina-dashboard";
import {
  DECLARED_ADR_PAIRS,
  legIdOf,
} from "@/modules/implied-fx/domain/declared-adr-pairs";
import type { ArgentinaIndicatorVintage } from "@/modules/macro-series/domain/argentina-indicator";
import { bcraSeriesKey } from "@/modules/macro-series/domain/bcra-monetary-source";
import { declaredArgentinaIndicator } from "@/modules/macro-series/domain/declared-argentina-indicators";
import { declaredCountryRisk } from "@/modules/macro-series/domain/declared-country-risk";
import { declaredSoyIndicator } from "@/modules/macro-series/domain/declared-soy-indicators";
import type { SeriesDefinition } from "@/modules/macro-series/domain/series-definition";
import type { SeriesObservation } from "@/modules/macro-series/domain/series-observation";

import {
  ARGENTINA_SERIES,
  argentinaSeriesOf,
} from "./argentina-series-dataset";
import {
  ARGENTINA_SERIES_NEEDS,
  narrowArgentinaSources,
} from "./argentina-series-sources";

const READ_AT = "2026-12-07T15:00:00.000Z";
const SEEN = "2026-12-07T10:00:00.000Z";
const RUN = "00000000-0000-4000-8000-000000000001";

const spread = <T>(count: number, at: (index: number) => T): T[] =>
  Array.from({ length: count }, (_, index) => at(index));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Noventa días corridos hasta el corte. */
const DAYS = spread(90, (i) => iso(Date.UTC(2026, 11, 7) - (89 - i) * 864e5));
const WEEKDAYS = DAYS.filter(
  (on) => ![0, 6].includes(new Date(`${on}T00:00:00Z`).getUTCDay()),
);
/** Tres años enteros de meses, para que haya años fiscales completos. */
const MONTHS = spread(47, (i) => iso(Date.UTC(2023, i, 1)));
/** El oficial falta los lunes y el CCL los viernes: fechas que no coinciden. */
const without = (weekday: number) =>
  WEEKDAYS.filter((on) => new Date(`${on}T00:00:00Z`).getUTCDay() !== weekday);

const { wholesaleUsd, bandLow, bandHigh, reserves } = DASHBOARD_BCRA_VARIABLES;
const bcraDates = new Map<string, readonly string[]>(
  Object.values(DASHBOARD_BCRA_VARIABLES).map((id) => [
    bcraSeriesKey(id),
    id === wholesaleUsd
      ? without(1)
      : id === bandLow || id === bandHigh
        ? DAYS
        : id === reserves
          ? WEEKDAYS
          : MONTHS,
  ]),
);

function definition(seriesKey: string): SeriesDefinition {
  return {
    validFrom: "2000-01-01T00:00:00.000Z",
    validTo: null,
    availableAt: "2000-01-01T00:00:00.000Z",
    supersededAt: null,
    sourceId: "bcra-monetarias-v4",
    sourceDocumentId: null,
    contentHash: "a".repeat(64),
    recordedAt: SEEN,
    definitionId: RUN,
    seriesKey,
    externalId: seriesKey.split(":")[1]!,
    description: "Serie sintética",
    category: "Principales Variables",
    seriesType: "Saldo",
    frequency: "daily",
    unit: "En millones de ARS",
    currencyCode: "ARS",
    firstReportedOn: "2000-01-01",
    methodology: null,
    parserVersion: "test",
    ingestionRunId: RUN,
  };
}

const observation = (
  seriesKey: string,
  periodOn: string,
  value: string,
): SeriesObservation => ({
  seriesKey,
  periodOn,
  revision: 0,
  value,
  withdrawn: false,
  availableAt: SEEN,
  supersededAt: null,
  recordedAt: SEEN,
  ingestionRunId: RUN,
});

const vintage = (
  indicatorId: string,
  periodOn: string,
  value: string,
): ArgentinaIndicatorVintage => ({
  indicatorId,
  periodOn,
  value,
  missingReason: null,
  sourceNote: null,
  availableAt: SEEN,
  recordedAt: SEEN,
  revision: 0,
  segment: (declaredArgentinaIndicator(indicatorId) ??
    declaredSoyIndicator(indicatorId) ??
    declaredCountryRisk(indicatorId))!.segment,
  sourceRunId: RUN,
});

function indicatorDates(id: string): readonly string[] {
  if (id === "gdp_nominal_annual")
    return ["2023-01-01", "2024-01-01", "2025-01-01"];
  return id.startsWith("soy_") || id === "usd_bna_divisas_buyer"
    ? without(3)
    : MONTHS;
}

/** Una base sintética que anota qué se le pidió. */
function syntheticSources() {
  const asked = {
    indicators: new Set<string>(),
    bcra: new Set<string>(),
    legs: 0,
  };
  const sources: ArgentinaDashboardDependencies = {
    now: () => READ_AT,
    indicators: {
      allObservationsOf: async (ids) =>
        new Map(
          ids.map((id) => {
            asked.indicators.add(id);
            return [
              id,
              indicatorDates(id).map((on, i) =>
                vintage(id, on, String(100 + id.length * 7 + i)),
              ),
            ];
          }),
        ),
      chartObservations: async ({ indicatorId }) => {
        asked.indicators.add(indicatorId);
        return WEEKDAYS.map((on, i) =>
          vintage(indicatorId, on, String(500 + i)),
        );
      },
    },
    macro: {
      listSeriesDefinitions: async (key) => {
        asked.bcra.add(key);
        return [definition(key)];
      },
      listObservations: async (key) => {
        const base = [...bcraDates.keys()].indexOf(key) + 1;
        return (bcraDates.get(key) ?? []).map((on, i) =>
          observation(key, on, String(base * 1_000 + i)),
        );
      },
    },
    adrPairs: {
      listLegCloses: async (legIds) => {
        asked.legs += 1;
        return DECLARED_ADR_PAIRS.slice(0, 4).flatMap((pair, n) =>
          without(5).flatMap((marketDate, i) =>
            (["adr", "local"] as const)
              .map((side) => ({
                legId: legIdOf(pair.pairId, side),
                marketDate,
                close:
                  side === "adr" ? String(10 + n) : String(15_000 + n * 9 + i),
                currency: side === "adr" ? "USD" : "ARS",
                recordedAt: SEEN,
              }))
              .filter((close) => legIds.includes(close.legId)),
          ),
        );
      },
    },
  };
  return { sources, asked };
}

const read = async (sources: ArgentinaDashboardDependencies) =>
  argentinaSeriesOf(await loadArgentinaDashboard(sources)).series;

describe("narrowArgentinaSources (`F15-28`)", () => {
  it("toda serie declarada dice qué lee, y ninguna de más", () => {
    expect(Object.keys(ARGENTINA_SERIES_NEEDS).sort()).toEqual(
      ARGENTINA_SERIES.map((series) => series.id).sort(),
    );
  });

  it("cada serie sola da los mismos puntos que leyendo la página entera", async () => {
    const whole = await read(syntheticSources().sources);
    for (const { id } of ARGENTINA_SERIES) {
      const expected = whole.find((series) => series.id === id)!.points;
      // Con una fixture vacía la igualdad no probaría nada.
      expect(
        expected.some((point) => point.value !== null),
        id,
      ).toBe(true);
      const alone = await read(
        narrowArgentinaSources(syntheticSources().sources, [id]),
      );
      expect(alone.find((series) => series.id === id)!.points, id).toEqual(
        expected,
      );
    }
  });

  it("no va a la base por lo que la serie pedida no usa", async () => {
    const { sources, asked } = syntheticSources();
    await read(narrowArgentinaSources(sources, ["usd_official", "emae_sa"]));
    expect([...asked.indicators]).toEqual(["emae_sa"]);
    expect([...asked.bcra]).toEqual([bcraSeriesKey(wholesaleUsd)]);
    expect(asked.legs).toBe(0);

    const none = syntheticSources();
    await read(narrowArgentinaSources(none.sources, []));
    expect(none.asked.indicators.size + none.asked.bcra.size).toBe(0);
    expect(none.asked.legs).toBe(0);
  });

  it("una serie sin declarar falla en vez de salir vacía", () => {
    expect(() =>
      narrowArgentinaSources(syntheticSources().sources, ["merval"]),
    ).toThrow("series_not_declared");
  });
});
