import "server-only";

import type { EvaluationStore } from "@/modules/real-estate/application/evaluation-store";
import type { ListingStore } from "@/modules/real-estate/application/listing-store";
import type { LocationStore } from "@/modules/real-estate/application/location-store";
import type { ArgentinaIndicatorRepository } from "@/modules/macro-series/application/argentina-indicator-repository";
import type { ArgentinaIndicatorVintage } from "@/modules/macro-series/domain/argentina-indicator";
import {
  MAX_OBSERVATIONS_PER_SERIES,
  type MacroSeriesRepository,
} from "@/modules/macro-series/application/macro-series-repository";
import type { SeriesObservation } from "@/modules/macro-series/domain/series-observation";
import {
  MAX_LEG_CLOSES_PER_READ,
  type AdrPairRepository,
  type StoredAdrLegClose,
} from "@/modules/implied-fx/application/adr-pair-repository";
import {
  benchmarkSeriesQuerySchema,
  priceEventsQuerySchema,
  priceSeriesQuerySchema,
  type PriceRepository,
} from "@/modules/prices/application/price-repository";
import type {
  DailyClose,
  PriceEvent,
} from "@/modules/prices/domain/daily-close";
import type { BenchmarkClose } from "@/modules/prices/domain/declared-benchmarks";
import type { ValuationRunRepository } from "@/modules/valuation/application/valuation-run-repository";
import type { UniverseRepository } from "@/modules/universe/application/universe-repository";
import type { ClassificationRepository } from "@/modules/classification/application/classification-repository";
import type { CedearRegistryRepository } from "@/modules/cedears/application/cedear-registry-repository";
import type { CalendarReader } from "@/server/db/postgres-calendar-repository";
import type { SymbolResolutionReader } from "@/server/db/postgres-symbol-resolution-reader";
import type { PriceTailSources } from "@/server/db/postgres-price-repository";

import { refreshByTail, type TailShape, type TailSource } from "./tail-merge";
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
  /** La lectura por huella (`F15-29`); sin ella, la entera del almacén. */
  reads: Pick<ListingStore, "readMarket"> = store,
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
        load: () => reads.readMarket(),
      }),
  };
}

export function cachedLocationStore(
  store: LocationStore,
  cache: VersionedReadCache,
  /** Las lecturas por huella (`F15-29`); sin ellas, las enteras del almacén. */
  reads: Pick<
    LocationStore,
    "readState" | "listListingLocations" | "listLandValueLookups"
  > = store,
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
        load: () => reads.readState(),
      }),
    listListingLocations: () =>
      cache.read({
        dataset: "location-store.listListingLocations",
        tables: ["re_listings", "re_listing_locations"],
        load: () => reads.listListingLocations(),
      }),
    listLandValueLookups: () =>
      cache.read({
        dataset: "location-store.listLandValueLookups",
        tables: ["re_point_land_value_lookups"],
        load: () => reads.listLandValueLookups(),
      }),
  };
}

/**
 * La fila de indicador no lleva `superseded_at`. No hace falta: una revisión
 * inserta su fila en el mismo período y la misma transacción en que cierra la
 * anterior, así que la cuenta de filas ya la ve.
 */
const vintageShape: TailShape<ArgentinaIndicatorVintage> = {
  partitionOf: (row) => row.indicatorId,
  atOf: (row) => row.periodOn,
  isSuperseded: () => false,
  compare: (left, right) =>
    left.indicatorId.localeCompare(right.indicatorId) ||
    left.periodOn.localeCompare(right.periodOn) ||
    left.revision - right.revision,
};

export function cachedArgentinaIndicatorRepository(
  repository: ArgentinaIndicatorRepository,
  cache: VersionedReadCache,
  tail: TailSource<ArgentinaIndicatorVintage>,
): ArgentinaIndicatorRepository {
  return {
    ...repository,
    allObservationsOf: (indicatorIds) => {
      const partitions = [...indicatorIds].sort();
      return cache.read({
        dataset: "argentina-indicator.allObservationsOf",
        params: partitions,
        tables: [
          "argentina_indicator_observations",
          "argentina_indicator_definitions",
        ],
        load: () => repository.allObservationsOf(indicatorIds),
        // El segmento de cada fila sale de las definiciones: si cambiaron, se
        // relee entero (`F15-05`).
        refresh: async (previous, changed) => {
          if (changed.includes("argentina_indicator_definitions")) return null;
          const rows = await refreshByTail({
            previous: [...previous.values()].flat(),
            partitions,
            shape: vintageShape,
            source: tail,
          });
          const byIndicator = new Map<string, ArgentinaIndicatorVintage[]>(
            indicatorIds.map((id) => [id, []]),
          );
          for (const row of rows) byIndicator.get(row.indicatorId)?.push(row);
          return byIndicator;
        },
      });
    },
  };
}

const observationShape: TailShape<SeriesObservation> = {
  partitionOf: (row) => row.seriesKey,
  atOf: (row) => row.periodOn,
  isSuperseded: (row) => row.supersededAt !== null,
  compare: (left, right) =>
    left.periodOn.localeCompare(right.periodOn) ||
    left.revision - right.revision,
};

export function cachedMacroSeriesRepository(
  repository: MacroSeriesRepository,
  cache: VersionedReadCache,
  observationTailOf: (seriesKey: string) => TailSource<SeriesObservation>,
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
    listObservations: async (seriesKey) => {
      const whole = await cache.read<readonly SeriesObservation[]>({
        dataset: "macro-series.listObservations",
        params: seriesKey,
        tables: ["macro_series_observations", "macro_series_definitions"],
        load: () => repository.listObservations(seriesKey),
        // Las filas no leen definiciones: la diferencia vale con cualquiera
        // de las dos tablas movida (`F15-05`).
        refresh: (previous) =>
          refreshByTail({
            previous,
            partitions: [seriesKey],
            shape: observationShape,
            source: observationTailOf(seriesKey),
          }),
      });
      if (whole.length > MAX_OBSERVATIONS_PER_SERIES)
        throw new Error(
          `${seriesKey} exceeded ${MAX_OBSERVATIONS_PER_SERIES} revisions`,
        );
      return whole;
    },
  };
}

/**
 * Las patas se guardan sin la fecha efectiva en la clave y se cortan en
 * memoria (`F15-05`): el tope es la fecha de hoy y movía la clave cada día.
 * Un cierre nuevo de cada pata es una fila de diferencia.
 */
const legShape: TailShape<StoredAdrLegClose> = {
  partitionOf: (row) => row.legId,
  atOf: (row) => row.marketDate,
  isSuperseded: () => false,
  compare: (left, right) =>
    left.marketDate.localeCompare(right.marketDate) ||
    left.legId.localeCompare(right.legId),
};

/** Ninguna pata tiene un cierre después de este día. */
const OPEN_END = "9999-12-31";

export function cachedAdrPairRepository(
  repository: AdrPairRepository,
  cache: VersionedReadCache,
  tailOf: (fromOn: string | undefined) => TailSource<StoredAdrLegClose>,
): AdrPairRepository {
  return {
    ...repository,
    listLegCloses: async (legIds, untilOn, fromOn) => {
      const partitions = [...new Set(legIds)].sort();
      const whole = await cache.read<readonly StoredAdrLegClose[]>({
        dataset: "adr-pair.listLegCloses",
        params: { legIds: partitions, fromOn: fromOn ?? null },
        tables: ["adr_pair_closes"],
        load: async () =>
          [
            ...(await repository.listLegCloses(partitions, OPEN_END, fromOn)),
          ].sort(legShape.compare),
        refresh: (previous) =>
          refreshByTail({
            previous,
            partitions,
            shape: legShape,
            source: tailOf(fromOn),
          }),
      });
      const window = memoWindow(whole, untilOn, () =>
        whole.filter((close) => close.marketDate <= untilOn),
      );
      if (window.length > MAX_LEG_CLOSES_PER_READ)
        throw new Error(
          `adr pair read exceeded its limit of ${MAX_LEG_CLOSES_PER_READ} closes`,
        );
      return window;
    },
  };
}

/**
 * Una serie de precios se guarda **entera** por security y se corta en
 * memoria (`F15-05`): las matrices piden la ventana de cinco años hasta el
 * `as_of`, que se mueve cada día, y con la ventana en la clave cada día era
 * una lectura entera de cada security. Entera, un cierre nuevo es una fila de
 * diferencia. El corte repite el de SQL: fechas inclusivas y el mismo techo.
 */
const WHOLE_SERIES_LIMIT = 10_000;

const closeShape: TailShape<DailyClose> = {
  partitionOf: (row) => row.securityId,
  atOf: (row) => row.marketDate,
  isSuperseded: () => false,
  compare: (left, right) => left.marketDate.localeCompare(right.marketDate),
};

const eventShape: TailShape<PriceEvent> = {
  partitionOf: (row) => row.securityId,
  atOf: (row) => row.effectiveOn,
  isSuperseded: () => false,
  compare: (left, right) =>
    left.effectiveOn.localeCompare(right.effectiveOn) ||
    left.eventType.localeCompare(right.eventType),
};

const benchmarkShape: TailShape<BenchmarkClose> = {
  partitionOf: (row) => row.benchmarkId,
  atOf: (row) => row.marketDate,
  isSuperseded: () => false,
  compare: (left, right) => left.marketDate.localeCompare(right.marketDate),
};

/**
 * El corte de una entrada se recuerda mientras la entrada viva: en caliente,
 * la misma ventana devuelve el mismo arreglo, congelado como la entrada.
 */
const windows = new WeakMap<object, Map<string, readonly unknown[]>>();

function memoWindow<Row>(
  whole: readonly Row[],
  key: string,
  cut: () => readonly Row[],
): readonly Row[] {
  let byKey = windows.get(whole);
  if (byKey === undefined) {
    byKey = new Map();
    windows.set(whole, byKey);
  }
  const known = byKey.get(key);
  if (known !== undefined) return known as readonly Row[];
  const window = Object.freeze([...cut()]);
  byKey.set(key, window);
  return window;
}

function windowOf<Row extends { readonly marketDate: string }>(
  rows: readonly Row[],
  query: { from: string | null; to: string | null; limit: number },
  overflow: string,
): readonly Row[] {
  const window = memoWindow(rows, `${query.from}|${query.to}`, () =>
    rows.filter(
      (row) =>
        (query.from === null || row.marketDate >= query.from) &&
        (query.to === null || row.marketDate <= query.to),
    ),
  );
  if (window.length > query.limit) throw new Error(overflow);
  return window;
}

export function cachedPriceRepository(
  repository: PriceRepository,
  cache: VersionedReadCache,
  tails: PriceTailSources,
): PriceRepository {
  return {
    ...repository,
    loadSeries: async (query) => {
      const parsed = priceSeriesQuerySchema.parse(query);
      const whole = await cache.read<readonly DailyClose[]>({
        dataset: "price.loadSeries",
        params: parsed.securityId,
        tables: ["security_prices"],
        load: () =>
          repository.loadSeries({
            securityId: parsed.securityId,
            limit: WHOLE_SERIES_LIMIT,
          }),
        refresh: (previous) =>
          refreshByTail({
            previous,
            partitions: [parsed.securityId],
            shape: closeShape,
            source: tails.closes,
          }),
      });
      return windowOf(
        whole,
        parsed,
        `price series read exceeded its limit of ${parsed.limit} rows for ${parsed.securityId}`,
      );
    },
    loadEvents: async (query) => {
      const parsed = priceEventsQuerySchema.parse(query);
      const whole = await cache.read<readonly PriceEvent[]>({
        dataset: "price.loadEvents",
        params: parsed.securityId,
        tables: ["price_events"],
        load: () =>
          repository.loadEvents({
            securityId: parsed.securityId,
            limit: 1_000,
          }),
        refresh: (previous) =>
          refreshByTail({
            previous,
            partitions: [parsed.securityId],
            shape: eventShape,
            source: tails.events,
          }),
      });
      if (whole.length > parsed.limit)
        throw new Error(
          `price events read exceeded its limit of ${parsed.limit} rows for ${parsed.securityId}`,
        );
      return whole;
    },
    loadBenchmarkSeries: async (query) => {
      const parsed = benchmarkSeriesQuerySchema.parse(query);
      const whole = await cache.read<readonly BenchmarkClose[]>({
        dataset: "price.loadBenchmarkSeries",
        params: parsed.benchmarkId,
        tables: ["benchmark_prices"],
        load: () =>
          repository.loadBenchmarkSeries({
            benchmarkId: parsed.benchmarkId,
            limit: WHOLE_SERIES_LIMIT,
          }),
        refresh: (previous) =>
          refreshByTail({
            previous,
            partitions: [parsed.benchmarkId],
            shape: benchmarkShape,
            source: tails.benchmarks,
          }),
      });
      return windowOf(
        whole,
        parsed,
        `benchmark series read exceeded its limit of ${parsed.limit} rows for ${parsed.benchmarkId}`,
      );
    },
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
        tables: [
          "listing_versions",
          "listing_symbols",
          "security_versions",
          "depositary_program_versions",
        ],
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
    readEvidence: (runId, listingKey) =>
      cache.read({
        dataset: "evaluation-store.readEvidence",
        params: { runId, listingKey },
        tables: ["re_evaluation_runs", "re_unit_evaluations"],
        load: () => store.readEvidence(runId, listingKey),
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
