import type { CaptureOutcome } from "../domain/capture-request";
import type {
  ListingCapture,
  RealEstatePortal,
  SellerTag,
} from "../domain/listing-capture";
import type {
  PortalRemoval,
  RemovalOutcome,
} from "../domain/listing-removal-contract";
import type {
  ListingRevision,
  ListingStatus,
  StoredListing,
} from "../domain/listing-revisions";
import type {
  ExclusionEntry,
  LatestExclusionEntries,
} from "../domain/listing-exclusion";
import type { MatchDecision } from "../domain/listing-units";
import type { RentalTerms } from "../domain/rental-terms";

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
  /**
   * Aplica la baja que leyó la extensión (`F13-33`) a los avisos del portal con
   * esa URL canónica. Idempotente: reenviarla es `already_removed`.
   */
  readonly applyRemoval: (
    removal: PortalRemoval,
    recordedAt: string,
  ) => Promise<RemovalOutcome>;
  /** El owner dice que el aviso ya no está, o que sigue publicado (`F13-33`). */
  readonly recordOwnerStatus: (input: {
    readonly listing: ListingRef;
    readonly status: ListingStatus;
    readonly decidedAt: string;
  }) => Promise<"recorded" | "unchanged" | "unknown_listing">;
  /** El aviso con toda su cadena, de la primera revisión a la última. */
  readonly readListing: (
    source: RealEstatePortal,
    externalId: string,
  ) => Promise<StoredListingHistory | null>;
  /** El aviso con alguna de esas URL canónicas (`F15-15`), o `null`. */
  readonly findByUrl: (
    canonicalUrls: readonly string[],
  ) => Promise<ListingRef | null>;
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
  /**
   * La decisión del owner sobre si el aviso es una venta de propiedad
   * (`F13-26`); `unchanged` si ya era la vigente.
   */
  readonly recordExclusion: (input: {
    readonly listing: ListingRef;
    readonly entry: Extract<ExclusionEntry, { basis: "owner" }>;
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
  /** La URL de su primera foto (`F13-18`), o `null` hasta que una página la trae. */
  readonly coverPhotoUrl: string | null;
  /** Etiquetas sin peso (`F15-01`), o `null` si ninguna página las evaluó. */
  readonly sellerTags: readonly SellerTag[] | null;
  /** Cómo se alquila (`F15-16`), o `null` si ninguna página lo dijo. */
  readonly rentalTerms: RentalTerms | null;
};

export type StoredMatchDecision = {
  readonly a: ListingRef;
  readonly b: ListingRef;
  readonly decision: MatchDecision;
  readonly decidedAt: string;
};

export type StoredExclusion = {
  readonly listing: ListingRef;
  readonly latest: LatestExclusionEntries;
};

export type ListingMarket = {
  readonly listings: readonly MarketListing[];
  /** La última decisión de cada par. */
  readonly decisions: readonly StoredMatchDecision[];
  /** La última entrada del owner y de la regla por aviso (`F13-26`). */
  readonly exclusions: readonly StoredExclusion[];
};
