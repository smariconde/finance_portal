import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import {
  createPostgresAdrPairRepository,
  createPostgresAdrPairTailSource,
} from "@/server/db/postgres-adr-pair-repository";
import {
  createPostgresArgentinaIndicatorRepository,
  createPostgresArgentinaIndicatorTailSource,
} from "@/server/db/postgres-argentina-indicator-repository";
import { readDataVersions } from "@/server/db/postgres-data-versions";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import { createPostgresLocationStore } from "@/server/db/postgres-location-store";
import {
  createPostgresMacroSeriesRepository,
  createPostgresMacroSeriesTailSource,
} from "@/server/db/postgres-macro-series-repository";
import {
  createPostgresPriceRepository,
  createPostgresPriceTailSources,
} from "@/server/db/postgres-price-repository";
import { createPostgresValuationRunRepository } from "@/server/db/postgres-valuation-run-repository";
import { createPostgresUniverseRepository } from "@/server/db/postgres-universe-repository";
import { createPostgresClassificationRepository } from "@/server/db/postgres-classification-repository";
import { createPostgresCalendarRepository } from "@/server/db/postgres-calendar-repository";
import { createPostgresCedearRegistryRepository } from "@/server/db/postgres-cedear-registry-repository";
import { createPostgresSymbolResolutionReader } from "@/server/db/postgres-symbol-resolution-reader";
import { EARNINGS_CALENDAR_DATASET } from "@/modules/market-calendar/domain/earnings-calendar";
import * as schema from "@/server/db/schema";
import {
  cachedAdrPairRepository,
  cachedArgentinaIndicatorRepository,
  cachedListingStore,
  cachedLocationStore,
  cachedMacroSeriesRepository,
  cachedPriceRepository,
  cachedValuationRunRepository,
  cachedUniverseRepository,
  cachedClassificationRepository,
  cachedCalendarReader,
  cachedCedearRegistryRepository,
  cachedSymbolResolutionReader,
} from "@/server/read-cache/cached-repositories";
import { createVersionedReadCache } from "@/server/read-cache/versioned-read-cache";

/**
 * `F10-11` (ADR 0090): con la caché caliente, cada lectura envuelta hace una
 * sola consulta —la de versiones— y devuelve lo mismo que el repositorio
 * directo; una escritura en cualquiera de sus tablas la hace releer.
 */
let queries = 0;
const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 1,
  prepare: false,
  debug: () => {
    queries += 1;
  },
});
const database = drizzle(client, { schema });

afterAll(async () => {
  await client.end();
});

const cache = createVersionedReadCache({
  maxBytes: 64 * 1024 * 1024,
  readVersions: (tables) => readDataVersions(database as never, tables),
  measure: async (load) => ({ value: await load(), bytes: 1 }),
});

const counted = async <T>(read: () => Promise<T>) => {
  const before = queries;
  const value = await read();
  return { value, queries: queries - before };
};

/** Una escritura que no cambia filas: igual sube la versión de la tabla. */
const touch = (table: string) =>
  database.execute(sql.raw(`delete from "${table}" where false`));

const db = database as never;
const listing = createPostgresListingStore(db);
const location = createPostgresLocationStore(db);
const indicators = createPostgresArgentinaIndicatorRepository(db);
const macro = createPostgresMacroSeriesRepository(db);
const adr = createPostgresAdrPairRepository(db);
const prices = createPostgresPriceRepository(db);
const priceTails = createPostgresPriceTailSources(db);
const runs = createPostgresValuationRunRepository(db);
const universe = createPostgresUniverseRepository(db);
const classifications = createPostgresClassificationRepository(db);
const calendar = createPostgresCalendarRepository(db);
const cedears = createPostgresCedearRegistryRepository(db);
const symbols = createPostgresSymbolResolutionReader(db);
/** Un ID que no existe también se guarda: `null` es una respuesta. */
const missingRunId = "00000000-0000-4000-8000-000000000000";

const cases: {
  readonly name: string;
  readonly direct: () => Promise<unknown>;
  readonly cached: () => Promise<unknown>;
  readonly table: string;
}[] = [
  {
    name: "listing-store.readMarket",
    direct: () => listing.readMarket(),
    cached: () => cachedListingStore(listing, cache).readMarket(),
    table: "re_listing_exclusions",
  },
  {
    name: "location-store.readState",
    direct: () => location.readState(),
    cached: () => cachedLocationStore(location, cache).readState(),
    table: "re_zoning_queries",
  },
  {
    name: "location-store.listListingLocations",
    direct: () => location.listListingLocations(),
    cached: () => cachedLocationStore(location, cache).listListingLocations(),
    table: "re_listing_locations",
  },
  {
    name: "location-store.listLandValueLookups",
    direct: () => location.listLandValueLookups(),
    cached: () => cachedLocationStore(location, cache).listLandValueLookups(),
    table: "re_point_land_value_lookups",
  },
  {
    name: "argentina-indicator.allObservationsOf",
    direct: () => indicators.allObservationsOf(["emae_sa", "ipc_nacional"]),
    cached: () =>
      cachedArgentinaIndicatorRepository(
        indicators,
        cache,
        createPostgresArgentinaIndicatorTailSource(db),
      ).allObservationsOf(["ipc_nacional", "emae_sa"]),
    table: "argentina_indicator_definitions",
  },
  {
    name: "macro-series.listObservations",
    direct: () => macro.listObservations("bcra-monetarias-v4:1"),
    cached: () =>
      cachedMacroSeriesRepository(macro, cache, (key) =>
        createPostgresMacroSeriesTailSource(db, key),
      ).listObservations("bcra-monetarias-v4:1"),
    table: "macro_series_observations",
  },
  {
    name: "macro-series.listSeriesDefinitions",
    direct: () => macro.listSeriesDefinitions("bcra-monetarias-v4:1"),
    cached: () =>
      cachedMacroSeriesRepository(macro, cache, (key) =>
        createPostgresMacroSeriesTailSource(db, key),
      ).listSeriesDefinitions("bcra-monetarias-v4:1"),
    table: "macro_series_definitions",
  },
  {
    name: "adr-pair.listLegCloses",
    direct: () => adr.listLegCloses(["GGAL.ADR", "GGAL.BA"], "2026-12-04"),
    cached: () =>
      cachedAdrPairRepository(adr, cache, (fromOn) =>
        createPostgresAdrPairTailSource(db, fromOn),
      ).listLegCloses(["GGAL.BA", "GGAL.ADR"], "2026-12-04"),
    table: "adr_pair_closes",
  },
  {
    name: "price.loadBenchmarkSeries",
    direct: () =>
      prices.loadBenchmarkSeries({
        benchmarkId: "sp500-total-return",
        from: "2026-01-01",
        to: "2026-12-04",
      }),
    cached: () =>
      cachedPriceRepository(prices, cache, priceTails).loadBenchmarkSeries({
        benchmarkId: "sp500-total-return",
        from: "2026-01-01",
        to: "2026-12-04",
      }),
    table: "benchmark_prices",
  },
  {
    name: "valuation-run.listLatestInWindow",
    direct: () =>
      runs.listLatestInWindow({
        from: "2026-11-01",
        to: "2026-12-04",
        methods: ["fcff_base"],
        statuses: ["computed"],
        limit: 600,
      }),
    cached: () =>
      cachedValuationRunRepository(runs, cache).listLatestInWindow({
        from: "2026-11-01",
        to: "2026-12-04",
        methods: ["fcff_base"],
        statuses: ["computed"],
        limit: 600,
      }),
    table: "valuation_runs",
  },
  {
    name: "universe.loadState",
    direct: () => universe.loadState({ indexId: "sp-500", versions: "all" }),
    cached: () =>
      cachedUniverseRepository(universe, cache).loadState({
        indexId: "sp-500",
        versions: "all",
      }),
    table: "listing_symbols",
  },
  {
    name: "identity.readSymbolGraph",
    direct: () => symbols.readSymbolGraph(),
    cached: () =>
      cachedSymbolResolutionReader(symbols, cache).readSymbolGraph(),
    table: "security_versions",
  },
  {
    name: "classification.loadClassifications",
    direct: () =>
      classifications.loadClassifications({
        taxonomyId: "sp500-wikipedia-gics-sector",
      }),
    cached: () =>
      cachedClassificationRepository(
        classifications,
        cache,
      ).loadClassifications({ taxonomyId: "sp500-wikipedia-gics-sector" }),
    table: "classification_assignments",
  },
  {
    name: "valuation-run.findById",
    direct: () => runs.findById(missingRunId),
    cached: () =>
      cachedValuationRunRepository(runs, cache).findById(missingRunId),
    table: "valuation_runs",
  },
  {
    name: "cedear-registry.loadRegistry",
    direct: () => cedears.loadRegistry({}),
    cached: () =>
      cachedCedearRegistryRepository(cedears, cache).loadRegistry({}),
    table: "depositary_ratios",
  },
  {
    name: "calendar.readHistory",
    direct: () => calendar.readHistory(EARNINGS_CALENDAR_DATASET),
    cached: () =>
      cachedCalendarReader(calendar, cache).readHistory(
        EARNINGS_CALENDAR_DATASET,
      ),
    table: "calendar_event_revisions",
  },
];

describe("read cache over PostgreSQL (F10-11)", () => {
  for (const testCase of cases) {
    it(`${testCase.name}: one query when warm, the same rows, a reload after a write`, async () => {
      const direct = await testCase.direct();
      const first = await counted(testCase.cached);
      expect(first.value).toEqual(direct);

      const warm = await counted(testCase.cached);
      expect(warm.queries).toBe(1);
      expect(warm.value).toBe(first.value);

      await touch(testCase.table);
      const reloaded = await counted(testCase.cached);
      expect(reloaded.queries).toBeGreaterThan(1);
      expect(reloaded.value).toEqual(direct);
    });
  }
});
