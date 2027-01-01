import type { ListingVerdict } from "../domain/best-use-verdict";
import type {
  EvaluationPayload,
  PublishedEvaluation,
  PublishedAssistantRows,
  PublishedIndex,
  PublishedToday,
  UnitEvaluation,
} from "./real-estate-evaluation";
import type { UnitEvidence } from "./unit-evidence";

/**
 * Las tablas que una corrida de evaluación lee (`F15-03`): si alguna cambió de
 * versión desde la última corrida, hay otra que hacer. Cada una tiene su
 * trigger de `data_versions` (ADR 0090).
 */
export const EVALUATION_INPUT_TABLES = [
  "re_listings",
  "re_listing_revisions",
  "re_listing_photo_fingerprints",
  "re_listing_match_decisions",
  "re_listing_exclusions",
  "re_listing_locations",
  "re_point_land_value_lookups",
  "re_geo_layer_releases",
  "macro_series_observations",
  "re_deal_settings",
  "re_portfolio",
  "re_theses",
] as const;

export type EvaluationInputTable = (typeof EVALUATION_INPUT_TABLES)[number];

/** La versión de cada tabla leída; `null` si nunca se escribió. */
export type EvaluationInputVersions = Readonly<
  Record<EvaluationInputTable, number | null>
>;

export const EVALUATION_TRIGGERS = [
  "surface_open",
  "owner_change",
  "manual",
  /**
   * La extensión terminó su barrido y vació su cola (`F15-04`): no hay que
   * esperar los 15 minutos sin avistajes.
   */
  "sweep_end",
] as const;
export type EvaluationTrigger = (typeof EVALUATION_TRIGGERS)[number];

/** Lo poco que hace falta para decidir si hay que evaluar de nuevo. */
export type EvaluationHead = {
  readonly runId: string;
  /** Una corrida de otra versión no está al día, aunque nada haya cambiado. */
  readonly ruleVersion: string;
  readonly evaluatedAt: string;
  readonly publishedAt: string;
  readonly inputVersions: EvaluationInputVersions;
};

export type EvaluationPublication = {
  readonly runId: string;
  readonly evaluatedAt: string;
  readonly publishedAt: string;
  readonly inputVersions: EvaluationInputVersions;
  readonly payload: EvaluationPayload;
  readonly contentHash: string;
  /** El registro de la corrida en `ingestion_runs`, el que cierra el ítem del job. */
  readonly ingestionRun: {
    readonly runId: string;
    readonly sourceId: string;
    readonly datasetId: string;
    readonly startedAt: string;
  };
};

/**
 * Cuántas corridas quedan guardadas: las anteriores se borran al publicar. La
 * vigente y la anterior, que puede estar leyendo una página abierta; cada una
 * ocupa unos 4 KB por casa y siete eran un cuarto de la base (`F15-29`).
 */
export const EVALUATION_RUNS_KEPT = 2;

export type EvaluationStore = {
  /** La última corrida publicada, entera, o `null` si todavía no hubo. */
  readLatest(): Promise<PublishedEvaluation | null>;
  /**
   * Lo de «Hoy» y la cartera de la última corrida, o `null` si no hay corrida
   * o es anterior a `real-estate-evaluation-1.1.0`.
   */
  readToday(): Promise<PublishedToday | null>;
  /**
   * El índice de la lista y el mapa de la última corrida, o `null` si no hay
   * corrida o es anterior a `real-estate-evaluation-1.2.0`.
   */
  readIndex(): Promise<PublishedIndex | null>;
  /**
   * Las filas de `properties` de la última corrida, o `null` si no hay
   * corrida o no las publicó.
   */
  readAssistantRows(): Promise<PublishedAssistantRows | null>;
  /**
   * Las filas enteras de esas casas en esa corrida, por la clave de su aviso
   * principal: lo que las tarjetas que se muestran necesitan.
   */
  readUnits(
    runId: string,
    listingKeys: readonly string[],
  ): Promise<ReadonlyMap<string, UnitEvaluation>>;
  /**
   * La evidencia de una casa en esa corrida (`F15-15`), por la clave de su
   * aviso principal: unos KB. `null` si la corrida no la publicó.
   */
  readEvidence(runId: string, listingKey: string): Promise<UnitEvidence | null>;
  readHead(): Promise<EvaluationHead | null>;
  /** Veredicto y `passingSince` de cada casa en esa corrida. */
  readVerdicts(
    runId: string,
  ): Promise<
    ReadonlyMap<
      string,
      { readonly verdict: ListingVerdict; readonly passingSince: string | null }
    >
  >;
  /** La versión de cada tabla que la corrida lee, ahora. */
  readInputVersions(): Promise<EvaluationInputVersions>;
  /** El último avistaje de cualquier aviso: si un barrido está en curso. */
  readLastSighting(): Promise<string | null>;
  /**
   * Publica la corrida entera en una transacción y borra las que pasan de
   * `EVALUATION_RUNS_KEPT`. Nunca deja una corrida a medias.
   */
  publish(publication: EvaluationPublication): Promise<void>;
};

export function sameInputVersions(
  a: EvaluationInputVersions,
  b: EvaluationInputVersions,
): boolean {
  return EVALUATION_INPUT_TABLES.every((table) => a[table] === b[table]);
}
