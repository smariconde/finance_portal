import type { CaptureOutcome } from "../domain/capture-request";
import type {
  ListingCapture,
  RealEstatePortal,
} from "../domain/listing-capture";
import type {
  ListingRevision,
  StoredListing,
} from "../domain/listing-revisions";
import type { MatchDecision } from "../domain/listing-units";

/**
 * Dónde viven los avisos (`re_listings`, `re_listing_revisions`), sus huellas
 * de fotos y las decisiones del owner sobre pares. La regla de cuándo hay
 * revisión es del dominio (`planListingCapture`, `planPhotoFingerprint`); una
 * implementación sólo carga el aviso con su última revisión bajo un lock,
 * aplica el plan y lo escribe en la misma transacción.
 */
export type ListingStore = {
  /** Aplica una captura ya validada. Idempotente: reenviarla es `out_of_order`. */
  readonly applyCapture: (
    capture: ListingCapture,
    recordedAt: string,
  ) => Promise<Exclude<CaptureOutcome, "rejected">>;
  /** El aviso con toda su cadena, de la primera revisión a la última. */
  readonly readListing: (
    source: RealEstatePortal,
    externalId: string,
  ) => Promise<StoredListingHistory | null>;
  /** Los avisos vistos más recientemente, con su última revisión. */
  readonly listRecent: (limit: number) => Promise<readonly StoredListing[]>;
  /**
   * Todos los avisos con su cadena, sus huellas vigentes y las decisiones del
   * owner: lo que la deduplicación y el historial leen (`F13-05`).
   */
  readonly readMarket: () => Promise<ListingMarket>;
  /**
   * Guarda la decisión del owner sobre un par; `unchanged` si ya era la
   * vigente, `unknown_listing` si alguno de los dos no existe.
   */
  readonly recordMatchDecision: (input: {
    readonly a: ListingRef;
    readonly b: ListingRef;
    readonly decision: MatchDecision;
    readonly decidedAt: string;
  }) => Promise<"recorded" | "unchanged" | "unknown_listing">;
};

export type ListingRef = {
  readonly source: RealEstatePortal;
  readonly externalId: string;
};

export type StoredListingHistory = Omit<StoredListing, "latest"> & {
  readonly revisions: readonly ListingRevision[];
};

export type MarketListing = StoredListingHistory & {
  /** Las huellas vigentes de sus fotos, o vacío si todavía no hay. */
  readonly photoDhashes: readonly string[];
  /** El número de alta del portal (`F13-16`), o `null` si ninguna tarjeta lo trajo. */
  readonly portalSequence: number | null;
};

export type StoredMatchDecision = {
  readonly a: ListingRef;
  readonly b: ListingRef;
  readonly decision: MatchDecision;
  readonly decidedAt: string;
};

export type ListingMarket = {
  readonly listings: readonly MarketListing[];
  /** La última decisión de cada par. */
  readonly decisions: readonly StoredMatchDecision[];
};
