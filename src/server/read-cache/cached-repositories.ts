import "server-only";

import type { EvaluationStore } from "@/modules/real-estate/application/evaluation-store";
import type { ListingStore } from "@/modules/real-estate/application/listing-store";
import type { LocationStore } from "@/modules/real-estate/application/location-store";
import type { ArgentinaIndicatorRepository } from "@/modules/macro-series/application/argentina-indicator-repository";
import type { MacroSeriesRepository } from "@/modules/macro-series/application/macro-series-repository";
import type { AdrPairRepository } from "@/modules/implied-fx/application/adr-pair-repository";
import type { PriceRepository } from "@/modules/prices/application/price-repository";
import type { ValuationRunRepository } from "@/modules/valuation/application/valuation-run-repository";
import type { UniverseRepository } from "@/modules/universe/application/universe-repository";
import type { ClassificationRepository } from "@/modules/classification/application/classification-repository";
import type { CedearRegistryRepository } from "@/modules/cedears/application/cedear-registry-repository";
import type { CalendarReader } from "@/server/db/postgres-calendar-repository";
import type { SymbolResolutionReader } from "@/server/db/postgres-symbol-resolution-reader";

import type { VersionedReadCache } from "./versioned-read-cache";

/**
 * Las lecturas que las superficies repiten enteras, envueltas en la caché por
 * versión (`F10-11`, ADR 0090). Cada una declara **todas** las tablas de las
 * que salen sus filas; una tabla de más sólo baja los aciertos, una de menos
 * serviría un dato viejo. Los joins con `ingestion_runs` leen `recorded_at`,
 * que nunca se actualiza. Ninguna de estas lecturas filtra por el corte del
 * request en SQL: el dominio corta en memoria con su propio `now`.
 *
 * Las escrituras y las lecturas que no están acá pasan derecho al
 * repositorio.
 */

export function cachedListingStore(
  store: ListingStore,
  cache: VersionedReadCache,
): ListingStore {
  return {
    ...store,
    readMarket: () =>
      cache.read({
        dataset: "listing-store.readMarket",
        tables: [
          "re_listings",
          "re_listing_revisions",
          "re_listing_photo_fingerprints",
          "re_listing_match_decisions",
          "re_listing_exclusions",
        ],
        load: () => store.readMarket(),
      }),
  };
}

export function cachedLocationStore(
  store: LocationStore,
  cache: VersionedReadCache,
): LocationStore {
  return {
    ...store,
    readState: () =>
      cache.read({
        dataset: "location-store.readState",
        tables: [
          "re_listings",
          "re_listing_revisions",
          "re_listing_locations",
          "re_address_geocodes",
          "re_point_parcel_lookups",
          "re_point_land_value_lookups",
          "re_zoning_queries",
          "re_listing_exclusions",
        ],
        load: () => store.readState(),
      }),
    listListingLocations: () =>
      cache.read({
        dataset: "location-store.listListingLocations",
        tables: ["re_listings", "re_listing_locations"],
        load: () => store.listListingLocations(),
      }),
    listLandValueLookups: () =>
      cache.read({
        dataset: "location-store.listLandValueLookups",
        tables: ["re_point_land_value_lookups"],
        load: () => store.listLandValueLookups(),
      }),
  };
}

export function cachedArgentinaIndicatorRepository(
  repository: ArgentinaIndicatorRepository,
  cache: VersionedReadCache,
): ArgentinaIndicatorRepository {
  return {
    ...repository,
    allObservationsOf: (indicatorIds) =>
      cache.read({
        dataset: "argentina-indicator.allObservationsOf",
        params: [...indicatorIds].sort(),
        tables: [
          "argentina_indicator_observations",
          "argentina_indicator_definitions",
        ],
        load: () => repository.allObservationsOf(indicatorIds),
      }),
  };
}

export function cachedMacroSeriesRepository(
  repository: MacroSeriesRepository,
  cache: VersionedReadCache,
): MacroSeriesRepository {
  return {
    ...repository,
    listSeriesDefinitions: (seriesKey) =>
      cache.read({
        dataset: "macro-series.listSeriesDefinitions",
        params: seriesKey,
        tables: ["macro_series_definitions"],
        load: () => repository.listSeriesDefinitions(seriesKey),
      }),
    listObservations: (seriesKey) =>
      cache.read({
        dataset: "macro-series.listObservations",
        params: seriesKey,
        tables: ["macro_series_observations", "macro_series_definitions"],
        load: () => repository.listObservations(seriesKey),
      }),
  };
}

export function cachedAdrPairRepository(
  repository: AdrPairRepository,
  cache: VersionedReadCache,
): AdrPairRepository {
  return {
    ...repository,
    listLegCloses: (legIds, untilOn, fromOn) =>
      cache.read({
        dataset: "adr-pair.listLegCloses",
        params: { legIds: [...legIds].sort(), untilOn, fromOn: fromOn ?? null },
        tables: ["adr_pair_closes"],
        load: () => repository.listLegCloses(legIds, untilOn, fromOn),
      }),
  };
}

export function cachedPriceRepository(
  repository: PriceRepository,
  cache: VersionedReadCache,
): PriceRepository {
  return {
    ...repository,
    loadSeries: (query) =>
      cache.read({
        dataset: "price.loadSeries",
        params: query,
        tables: ["security_prices"],
        load: () => repository.loadSeries(query),
      }),
    loadEvents: (query) =>
      cache.read({
        dataset: "price.loadEvents",
        params: query,
        tables: ["price_events"],
        load: () => repository.loadEvents(query),
      }),
    loadBenchmarkSeries: (query) =>
      cache.read({
        dataset: "price.loadBenchmarkSeries",
        params: query,
        tables: ["benchmark_prices"],
        load: () => repository.loadBenchmarkSeries(query),
      }),
  };
}

export function cachedValuationRunRepository(
  repository: ValuationRunRepository,
  cache: VersionedReadCache,
): ValuationRunRepository {
  return {
    ...repository,
    listLatestInWindow: (query) =>
      cache.read({
        dataset: "valuation-run.listLatestInWindow",
        params: query,
        tables: ["valuation_runs"],
        load: () => repository.listLatestInWindow(query),
      }),
    // Una corrida pesa ~80 KB y no cambia: `/cuenta` y el historial de
    // `/valuacion/[ticker]` la releían por ID en cada lectura (`F10-14`).
    findById: (valuationRunId) =>
      cache.read({
        dataset: "valuation-run.findById",
        params: valuationRunId,
        tables: ["valuation_runs"],
        load: () => repository.findById(valuationRunId),
      }),
  };
}

/**
 * El grafo de identidad (`F10-13`): cada matriz sectorial, cada sondeo de su
 * descarga y cada valuación lo leían entero (~2 MB). `loadState` no corta por
 * el corte en SQL: con `versions: "all"` trae la historia y el dominio decide
 * con `isEffectiveAt` e `isKnownAt`.
 */
export function cachedUniverseRepository(
  repository: UniverseRepository,
  cache: VersionedReadCache,
): UniverseRepository {
  return {
    ...repository,
    loadState: (query) =>
      cache.read({
        dataset: "universe.loadState",
        params: query,
        tables: [
          "legal_entity_versions",
          "security_versions",
          "listing_versions",
          "listing_symbols",
          "identifier_assignments",
          "index_memberships",
          "depositary_program_versions",
          "depositary_ratios",
        ],
        load: () => repository.loadState(query),
      }),
  };
}

export function cachedClassificationRepository(
  repository: ClassificationRepository,
  cache: VersionedReadCache,
): ClassificationRepository {
  return {
    ...repository,
    loadClassifications: (query) =>
      cache.read({
        dataset: "classification.loadClassifications",
        params: query,
        tables: ["classification_assignments"],
        load: () => repository.loadClassifications(query),
      }),
  };
}

/**
 * El registro de CEDEARs (`F10-14`): el calendario de earnings y la cuenta lo
 * leían entero en cada render. Sale de dos tablas que ya llevan versión
 * desde `0072`; el dominio corta la vigencia en memoria.
 */
export function cachedCedearRegistryRepository(
  repository: CedearRegistryRepository,
  cache: VersionedReadCache,
): CedearRegistryRepository {
  return {
    ...repository,
    loadRegistry: (query) =>
      cache.read({
        dataset: "cedear-registry.loadRegistry",
        params: query,
        tables: ["depositary_program_versions", "depositary_ratios"],
        load: () => repository.loadRegistry(query),
      }),
  };
}

/**
 * La historia del calendario de un dataset (`F10-14`, migración `0073`):
 * `calendarAsKnown` corta en memoria lo que antes cortaba el SQL. El join con
 * `ingestion_runs` lee estado e instantes, que una corrida nunca cambia; una
 * captura sin cambios no escribe revisiones ni mueve la historia, y su
 * instante lo lee `readObservedAt`, una fila sin caché.
 */
export function cachedCalendarReader(
  reader: CalendarReader,
  cache: VersionedReadCache,
): CalendarReader {
  return {
    ...reader,
    readHistory: (datasetId) =>
      cache.read({
        dataset: "calendar.readHistory",
        params: datasetId,
        tables: ["calendar_event_revisions"],
        load: () => reader.readHistory(datasetId),
      }),
  };
}

/**
 * Las columnas del grafo con las que se resuelve un símbolo (`F10-15`): el
 * calendario de earnings las lee en Inicio, `/cuenta`, `/plan` y
 * `/calendario`.
 */
export function cachedSymbolResolutionReader(
  reader: SymbolResolutionReader,
  cache: VersionedReadCache,
): SymbolResolutionReader {
  return {
    readSymbolGraph: () =>
      cache.read({
        dataset: "identity.readSymbolGraph",
        tables: ["listing_versions", "listing_symbols", "security_versions"],
        load: () => reader.readSymbolGraph(),
      }),
  };
}

/**
 * La última corrida de evaluación de inmuebles (`F15-03`): cambia sólo cuando
 * se publica otra, así que una captura del barrido no la invalida.
 */
export function cachedEvaluationStore(
  store: EvaluationStore,
  cache: VersionedReadCache,
): EvaluationStore {
  return {
    ...store,
    readLatest: () =>
      cache.read({
        dataset: "evaluation-store.readLatest",
        tables: ["re_evaluation_runs", "re_unit_evaluations"],
        load: () => store.readLatest(),
      }),
    readToday: () =>
      cache.read({
        dataset: "evaluation-store.readToday",
        tables: ["re_evaluation_runs"],
        load: () => store.readToday(),
      }),
    readIndex: () =>
      cache.read({
        dataset: "evaluation-store.readIndex",
        tables: ["re_evaluation_runs"],
        load: () => store.readIndex(),
      }),
    readAssistantRows: () =>
      cache.read({
        dataset: "evaluation-store.readAssistantRows",
        tables: ["re_evaluation_runs"],
        load: () => store.readAssistantRows(),
      }),
    readUnits: (runId, listingKeys) =>
      cache.read({
        dataset: "evaluation-store.readUnits",
        params: { runId, listingKeys },
        tables: ["re_evaluation_runs", "re_unit_evaluations"],
        load: () => store.readUnits(runId, listingKeys),
      }),
  };
}
