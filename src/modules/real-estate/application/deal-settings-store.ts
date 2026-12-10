import type { ChangeProvenance } from "../domain/change-provenance";
import type { DealSettings } from "../domain/deal-settings";

export type DealSettingsRevision = {
  readonly revision: number;
  readonly settings: DealSettings;
  readonly recordedAt: string;
  /** Quién la escribió y por qué (`change-provenance-1.0.0`, `F14-06`). */
  readonly provenance: ChangeProvenance;
};

/**
 * Los parámetros del owner (`re_deal_settings`, `F13-32`): revisiones
 * append-only. Se escribe bajo un lock y sólo sobre la revisión que se editó.
 */
export type DealSettingsStore = {
  /** La que rige, o `null` si el owner no cambió nada. */
  readonly readLatest: () => Promise<DealSettingsRevision | null>;
  /** Las últimas, de la más nueva a la más vieja. */
  readonly list: (limit: number) => Promise<readonly DealSettingsRevision[]>;
  readonly append: (
    /** La revisión sobre la que se editó; 0 si no había ninguna. */
    baseRevision: number,
    settings: DealSettings,
    recordedAt: string,
    /** Sin ella, el owner desde su página. */
    provenance?: ChangeProvenance,
  ) => Promise<"recorded" | "unchanged" | "conflict">;
};
