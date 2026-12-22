import type {
  ListingCapture,
  PageKind,
  ParseBasis,
  RealEstatePortal,
} from "../../../src/modules/real-estate/domain/listing-capture";
import type { PortalRemoval } from "../../../src/modules/real-estate/domain/listing-removal-contract";
import type { ListingFacts } from "../../../src/modules/real-estate/domain/listing-revisions";

/**
 * Lo que el content script le entrega a un adapter: el documento que el owner
 * ya abrió, reducido a texto. Nada de red: un adapter es una función pura y se
 * prueba con fixtures en Node (ADR 0089, Decisión 2).
 */
export type PortalDocument = {
  /** `location.href` al terminar de cargar. */
  readonly url: string;
  readonly capturedAt: string;
  /** `textContent` de cada selector de `embeddedStateSelectors`, o `null`. */
  readonly embeddedStates: Readonly<Record<string, string | null>>;
  /** `textContent` de cada `<script type="application/ld+json">`. */
  readonly jsonLd: readonly string[];
  /**
   * Las respuestas que la propia página pidió a su API y la extensión leyó al
   * pasar (`fetchCaptures`), sin pedir nada de nuevo. Ausente en un portal
   * que trae todo en el documento.
   */
  readonly fetched?: readonly FetchedResponse[];
};

/** Una respuesta de la API del portal que la página ya recibió. */
export type FetchedResponse = {
  /** La URL del pedido, con su consulta. */
  readonly url: string;
  readonly body: string;
};

/** Por qué un aviso de la página no viajó; un código cerrado, nunca el valor. */
export type SkipReason = string;

export type PortalReading =
  | {
      readonly kind: "captures";
      readonly pageKind: PageKind;
      readonly parseBasis: ParseBasis;
      readonly captures: readonly ListingCapture[];
      /** Cuántos avisos de la página se dejaron afuera, por motivo. */
      readonly skipped: Readonly<Record<SkipReason, number>>;
      /**
       * En un listado: su búsqueda normalizada y cuántas páginas tiene, para
       * que la rotación llegue a la última (`F13-16`). `null` en una ficha o
       * si el portal no lo dice.
       */
      readonly searchPages?: {
        readonly search: string;
        readonly pageCount: number;
      } | null;
    }
  /** El portal contestó que el aviso de esa ficha ya no existe (`F13-33`). */
  | {
      readonly kind: "removed";
      readonly removal: PortalRemoval;
    }
  /** La URL no es una ficha ni un listado del portal. */
  | { readonly kind: "not_a_listing_page" }
  /** Ninguna base cerró el contrato: se rechaza por nombre (Decisión 2). */
  | { readonly kind: "rejected"; readonly reason: string };

/** De dónde sale un campo del contrato en este portal, o por qué no sale. */
export type FieldSource =
  | { readonly basis: ParseBasis; readonly path: string }
  | {
      readonly absent: "not_published" | "ambiguous" | "computed_later";
      readonly note: string;
    };

/** Los campos que el adapter tiene que declarar: todos los hechos del aviso. */
export type DeclaredField =
  | keyof ListingFacts
  | "externalId"
  | "canonicalUrl"
  | "portalSequence"
  | "saleObject"
  | "coverPhotoUrl"
  | "sellerTags"
  | "rentalTerms";

export type PortalAdapter = {
  readonly sourceId: RealEstatePortal;
  /** La versión del parser: cambia cuando cambia lo que lee. */
  readonly version: string;
  /** Patrones de `matches` del content script; de acá salen los permisos. */
  readonly matches: readonly string[];
  /** La CDN de fotos, para los dHash de `F13-05`. */
  readonly photoHosts: readonly string[];
  /** `<script>` cuyo texto es el estado embebido de la aplicación. */
  readonly embeddedStateSelectors: readonly string[];
  /**
   * Estado repartido en muchos `<script>` sin atributos (el payload RSC de
   * Next.js, `self.__next_f.push(…)`): los de cada prefijo viajan como una
   * lista JSON de textos bajo `embeddedStates[key]`, en el orden del documento.
   */
  readonly embeddedStateScripts?: readonly {
    readonly key: string;
    readonly prefix: string;
  }[];
  /**
   * Rutas de la API del propio portal cuyas respuestas la página pide después
   * de cargar (un listado que se arma en el navegador). Las lee al pasar el
   * script del mundo de la página (`fetch-capture`), sin pedido propio.
   */
  readonly fetchCaptures?: readonly string[];
  /**
   * Si ya llegó lo que el adapter necesita de la página; mientras no, el
   * content script espera, con un tope (`READY_TIMEOUT_MS`), y después lee
   * igual (el adapter rechaza por nombre). Sin función, se lee al cargar.
   */
  readonly readyWhen?: (
    url: URL,
    fetched: readonly FetchedResponse[],
  ) => boolean;
  /** Si alguno está en el documento, es un desafío: el portal se detiene. */
  readonly challengeSelectors: readonly string[];
  /** Cada campo del contrato, con su base y su ruta o el motivo de ausencia. */
  readonly fields: Readonly<Record<DeclaredField, FieldSource>>;
  readonly pageKindOf: (url: URL) => PageKind | null;
  /**
   * Una búsqueda del portal como la guarda el barrido: ordenada por «más
   * recientes» y sin página, o `null` si la URL no es un listado.
   */
  readonly normalizeSearch: (url: string) => string | null;
  /** La página `page` (desde 0) de una búsqueda normalizada. */
  readonly searchPageUrl: (search: string, page: number) => string;
  /** Lo que el barrido recorre si el owner no guardó ninguna búsqueda. */
  readonly defaultSearches: readonly string[];
  /** Búsquedas que cambian poco y se turnan (`listing-sweep-1.5.0`). */
  readonly turnSearches: readonly string[];
  readonly read: (document: PortalDocument) => PortalReading;
  /**
   * Las fotos chicas de cada aviso de la página, hasta cinco, por su id
   * externo (`F13-05`). El service worker las baja de `photoHosts`, calcula
   * su dHash y manda la huella; la imagen nunca sale de la extensión.
   */
  readonly readPhotos: (
    document: PortalDocument,
  ) => Readonly<Record<string, readonly string[]>>;
};
