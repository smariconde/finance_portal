import type { BarrioProperties } from "../domain/cordoba-barrios";
import type { GeorefResult } from "../domain/georef-addresses";
import type { RealEstatePortal } from "../domain/listing-capture";
import type { ParsedLayerFeature, ParcelAtPoint } from "../domain/idecor-wfs";
import type { LandValueAmount, LandValueParcel } from "../domain/land-value";
import type { ApartmentCellProperties } from "../domain/parking-demand";
import type { ZoningFeatureProperties } from "../domain/idecor-wfs";
import type {
  LayerRelease,
  LocationListing,
  LocationReading,
} from "../domain/listing-location";
import type { ZoningQuery } from "../domain/zoning-resolution";

export type LocationLayerId =
  "idecor.cba-ordenanza-8256" | "cordoba.barrios" | "idecor.edificios-ph";

export type LayerPropertiesOf<L extends LocationLayerId> =
  L extends "cordoba.barrios"
    ? BarrioProperties
    : L extends "idecor.edificios-ph"
      ? ApartmentCellProperties
      : ZoningFeatureProperties;

/** Lo que hace falta para decidir qué preguntar y para resolver lecturas. */
export type LocationState = {
  /** Cada aviso con su última revisión. */
  readonly listings: readonly {
    readonly listingId: string;
    readonly listing: LocationListing;
  }[];
  /** La última lectura de cada aviso: qué leyó y de qué revisión salió. */
  readonly readings: ReadonlyMap<
    string,
    { readonly inputHash: string; readonly listingRevision: number }
  >;
  readonly geocodes: ReadonlyMap<string, GeorefResult>;
  readonly lookups: ReadonlyMap<string, readonly ParcelAtPoint[]>;
  /** El valor de la tierra alrededor de cada punto, sólo de la capa declarada. */
  readonly landValues: ReadonlyMap<string, readonly LandValueParcel[]>;
  readonly queries: ReadonlyMap<string, ZoningQuery>;
};

export type LayerStatus<L extends LocationLayerId> = {
  readonly release: LayerRelease<LayerPropertiesOf<L>> | null;
  /** La última corrida que la bajó, publicara o no una release nueva. */
  readonly checkedAt: string | null;
};

/**
 * La release vigente sin sus polígonos y cuándo se bajó la capa por última
 * vez (`F10-09`, ADR 0090): lo que basta para planear. Los polígonos pesan
 * ~3,7 MB por lectura y sólo los usa quien resuelve lecturas.
 */
export type LayerHead = {
  readonly release: {
    readonly releaseId: string;
    readonly observedAt: string;
  } | null;
  readonly checkedAt: string | null;
};

/** La corrida que respalda una escritura (ADR 0018). */
export type LocationRun = {
  readonly runId: string;
  readonly sourceId: string;
  readonly datasetId: string;
  readonly parserVersion: string;
  readonly subjectKey: string | null;
  readonly startedAt: string;
  readonly observedAt: string;
  readonly recordedAt: string;
};

export type StoredListingLocation = {
  readonly revision: number;
  readonly listingRevision: number;
  readonly reading: LocationReading;
  readonly resolvedAt: string;
};

export type LocationStore = {
  readonly readState: () => Promise<LocationState>;
  readonly readLayerHead: (layerId: LocationLayerId) => Promise<LayerHead>;
  readonly readLayer: <L extends LocationLayerId>(
    layerId: L,
  ) => Promise<LayerStatus<L>>;
  /** Una release nueva sólo si cambió el contenido; si no, la corrida es `duplicate`. */
  readonly recordLayer: <L extends LocationLayerId>(
    run: LocationRun,
    layerId: L,
    features: readonly ParsedLayerFeature<LayerPropertiesOf<L>>[],
  ) => Promise<{ readonly runId: string; readonly released: boolean }>;
  readonly recordGeocodes: (
    run: LocationRun,
    results: readonly {
      readonly addressKey: string;
      readonly result: GeorefResult;
    }[],
  ) => Promise<string>;
  /** También abre la parcela si es nueva (`re-parcel-1.0.0`). */
  readonly recordParcelLookup: (
    run: LocationRun,
    pointKey: string,
    parcels: readonly ParcelAtPoint[],
  ) => Promise<string>;
  /**
   * Las parcelas con valor de la tierra alrededor de un punto
   * (`land-value-index-1.0.0`): una revisión nueva sólo si cambió la capa o
   * lo que devolvió.
   */
  readonly recordLandValueLookup: (
    run: LocationRun,
    pointKey: string,
    layer: string,
    parcels: readonly LandValueParcel[],
  ) => Promise<string>;
  /**
   * El valor de cada parcela de la última consulta de cada punto en la capa
   * declarada, por `pointKey`. Sin la nomenclatura, que el índice no usa y es
   * casi todo lo que pesa (`F15-28`).
   */
  readonly listLandValueLookups: () => Promise<
    ReadonlyMap<string, readonly LandValueAmount[]>
  >;
  /** Escribe sólo las lecturas cuya entrada cambió; devuelve cuántas. */
  readonly recordReadings: (
    readings: readonly {
      readonly listingId: string;
      readonly inputHash: string;
      readonly reading: LocationReading;
    }[],
    resolvedAt: string,
  ) => Promise<number>;
  readonly recordZoningQuery: (query: ZoningQuery) => Promise<number>;
  /**
   * La última lectura de cada aviso que tenga una, por su clave en el portal
   * (`portal.id`): lo que lee el valor de referencia (`F13-07`).
   */
  readonly listListingLocations: () => Promise<
    ReadonlyMap<string, LocationReading>
  >;
  /** La última lectura de un aviso, por su clave en el portal. */
  readonly readListingLocation: (
    source: RealEstatePortal,
    externalId: string,
  ) => Promise<StoredListingLocation | null>;
};
