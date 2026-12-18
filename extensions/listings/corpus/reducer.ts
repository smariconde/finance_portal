import { createHash } from "node:crypto";

import type { RealEstatePortal } from "../../../src/modules/real-estate/domain/listing-capture";
import type { ExportedPage } from "../capture/messages";
import type { PortalDocument } from "../portals/types";

/**
 * El reductor de capturas reales (ADR 0089, Decisión 10). Una página que el
 * owner exportó desde el popup pasa por acá antes de entrar al repositorio
 * público como oráculo del adapter.
 *
 * `listing-corpus-reducer-1.0.0` trabaja con **lista blanca**: de cada aviso
 * quedan sólo las claves que el parser lee, y de las respuestas del estado
 * embebido sólo las de avisos. Así un campo nuevo que el portal agregue
 * mañana —un teléfono, un correo— no entra por omisión. Además:
 *
 * - la descripción no entra (puede traer teléfonos y nombres): su SimHash y
 *   `listing-features-1.0.0` se prueban con fixtures sintéticas;
 * - las fotos quedan como objetos vacíos, para conservar la cuenta;
 * - del agente queda sólo el nombre de la oficina, que es la `agency`;
 * - los encabezados de las respuestas, el JSON-LD y la consulta de las URLs
 *   no entran.
 */
export const LISTING_CORPUS_REDUCER_VERSION = "listing-corpus-reducer-1.1.0";

/**
 * Las versiones con las que hay archivos congelados. `1.1.0` (`F13-04`) suma
 * La Voz —el payload RSC de la ficha y la respuesta de `/api/search` que la
 * página pidió— y reduce Remax exactamente como `1.0.0`, así que sus archivos
 * no se recongelan.
 */
export const KNOWN_CORPUS_REDUCER_VERSIONS: readonly string[] = [
  "listing-corpus-reducer-1.0.0",
  LISTING_CORPUS_REDUCER_VERSION,
];

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

type StateReduction = {
  /** El selector del estado embebido que se conserva. */
  readonly stateSelector: string;
  /** Una respuesta del estado entra si su URL contiene alguno de estos. */
  readonly responseApis: readonly string[];
  /** Dónde están los avisos dentro de `b.data`: el objeto o una lista. */
  readonly listingsAt: (data: Json) => {
    readonly listings: Json[];
    readonly wrap: (reduced: Json[]) => Json;
  };
  /** Las claves de un aviso que sobreviven, con su reducción. */
  readonly keep: Readonly<Record<string, (value: Json) => Json>>;
};

const asIs = (value: Json) => value;
const valueOnly = (value: Json): Json =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? { value: (value.value ?? null) as Json }
    : null;
const valueList = (value: Json): Json =>
  Array.isArray(value) ? value.map(valueOnly) : null;
const featureLabels = (value: Json): Json =>
  Array.isArray(value)
    ? value.map((feature) =>
        feature !== null &&
        typeof feature === "object" &&
        !Array.isArray(feature)
          ? { value: typeof feature.value === "string" ? feature.value : null }
          : null,
      )
    : null;
const emptyObjects = (value: Json): Json =>
  Array.isArray(value) ? value.map(() => ({})) : null;
const coordinatesOnly = (value: Json): Json =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? { coordinates: (value.coordinates ?? null) as Json }
    : null;
const neighborhoodOnly = (value: Json): Json =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? { neighborhood: (value.neighborhood ?? null) as Json }
    : null;
const officeOnly = (value: Json): Json => {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return null;
  const office = value.office;
  return {
    officeName: typeof value.officeName === "string" ? value.officeName : null,
    office:
      office !== null && typeof office === "object" && !Array.isArray(office)
        ? { name: typeof office.name === "string" ? office.name : null }
        : null,
  };
};

const REMAX_REDUCTION: StateReduction = {
  stateSelector: "script#ng-state",
  responseApis: [
    "/api/listings/findBySlug/",
    "/api/listings/findAllWithEntrepreneurships",
  ],
  listingsAt: (data) => {
    if (
      data !== null &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      Array.isArray(data.data)
    ) {
      const page = data;
      return {
        listings: page.data as Json[],
        wrap: (reduced) => ({
          data: reduced,
          page: (page.page ?? null) as Json,
          pageSize: (page.pageSize ?? null) as Json,
          totalPages: (page.totalPages ?? null) as Json,
          totalItems: (page.totalItems ?? null) as Json,
        }),
      };
    }
    return { listings: [data], wrap: (reduced) => reduced[0] };
  },
  keep: {
    id: asIs,
    entityId: asIs,
    slug: asIs,
    internalId: asIs,
    title: asIs,
    entrepreneurship: asIs,
    operation: valueOnly,
    type: valueOnly,
    listingStatus: valueOnly,
    price: asIs,
    priceExposure: asIs,
    currency: valueOnly,
    expensesPrice: asIs,
    expensesCurrency: valueOnly,
    dimensionCovered: asIs,
    dimensionTotalBuilt: asIs,
    dimensionLand: asIs,
    dimensionUncovered: asIs,
    dimensionSemicovered: asIs,
    totalRooms: asIs,
    bedrooms: asIs,
    bathrooms: asIs,
    toilets: asIs,
    floors: asIs,
    parkingSpaces: asIs,
    yearBuilt: asIs,
    aptCredit: asIs,
    conditions: valueList,
    features: featureLabels,
    displayAddress: asIs,
    geo: neighborhoodOnly,
    location: coordinatesOnly,
    associate: officeOnly,
    photos: emptyObjects,
  },
};

export type ReducedPage = {
  readonly reducer: string;
  readonly source: RealEstatePortal;
  /** La versión del adapter que leyó la página al exportarla. */
  readonly adapterVersion: string;
  readonly document: PortalDocument;
};

export class CorpusReductionError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CorpusReductionError";
  }
}

function reduceListing(listing: Json, keep: StateReduction["keep"]): Json {
  if (listing === null || typeof listing !== "object" || Array.isArray(listing))
    return null;
  const out: { [key: string]: Json } = {};
  for (const [key, reduce] of Object.entries(keep)) {
    if (key in listing) out[key] = reduce(listing[key] ?? null);
  }
  return out;
}

/** Remax: del estado embebido sólo las respuestas de avisos. */
function reduceRemax(document: PortalDocument): PortalDocument {
  const reduction = REMAX_REDUCTION;
  const stateText = document.embeddedStates[reduction.stateSelector];
  if (typeof stateText !== "string")
    throw new CorpusReductionError("state_missing");

  let state: Json;
  try {
    state = JSON.parse(stateText) as Json;
  } catch {
    throw new CorpusReductionError("state_not_json");
  }
  if (state === null || typeof state !== "object" || Array.isArray(state))
    throw new CorpusReductionError("state_not_object");

  const kept: { [key: string]: Json } = {};
  let index = 0;
  for (const entry of Object.values(state)) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry))
      continue;
    const u = entry.u;
    if (
      typeof u !== "string" ||
      !reduction.responseApis.some((api) => u.includes(api))
    )
      continue;
    const body = entry.b;
    if (body === null || typeof body !== "object" || Array.isArray(body))
      continue;
    const { listings, wrap } = reduction.listingsAt(
      (body.data ?? null) as Json,
    );
    kept[`r${index}`] = {
      // Sólo la ruta: la consulta puede traer parámetros de seguimiento.
      u: u.split("?")[0],
      s: (entry.s ?? null) as Json,
      b: {
        data: wrap(
          listings.map((listing) => reduceListing(listing, reduction.keep)),
        ),
      },
    };
    index += 1;
  }
  if (index === 0) throw new CorpusReductionError("no_listing_response");

  const url = new URL(document.url);
  return {
    url: `${url.origin}${url.pathname}`,
    capturedAt: document.capturedAt,
    embeddedStates: { [reduction.stateSelector]: JSON.stringify(kept) },
    jsonLd: [],
  };
}

const isObject = (value: Json): value is { [key: string]: Json } =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const pick =
  (keys: readonly string[]) =>
  (value: Json): Json =>
    isObject(value)
      ? Object.fromEntries(
          keys.filter((key) => key in value).map((key) => [key, value[key]]),
        )
      : null;
const listOf =
  (reduce: (value: Json) => Json) =>
  (value: Json): Json =>
    Array.isArray(value) ? value.map(reduce) : null;
/** Las fotos de La Voz: cuántas, nunca sus URLs. */
const carouselCount = (value: Json): Json => {
  if (!isObject(value) || !isObject(value.images ?? null)) return null;
  const images = value.images as { [key: string]: Json };
  return {
    images: {
      ...("count" in images ? { count: images.count } : {}),
      ...(Array.isArray(images.carousel)
        ? { carousel: images.carousel.map(() => ({})) }
        : {}),
    },
  };
};
/** Quien publica: el rol y el nombre del comercio; de un particular, nada. */
const publisher =
  (roleKey: string, nameKey: string) =>
  (value: Json): Json => {
    if (!isObject(value)) return null;
    const role = typeof value[roleKey] === "string" ? value[roleKey] : null;
    return {
      [roleKey]: role,
      [nameKey]:
        role === "Particular" || typeof value[nameKey] !== "string"
          ? null
          : value[nameKey],
    };
  };

/**
 * La ficha de La Voz: sin descripción, contacto, catastro, avisos del mismo
 * vendedor ni nombre de un particular.
 */
const LAVOZ_DETAIL_KEEP: Readonly<Record<string, (value: Json) => Json>> = {
  id: asIs,
  category: pick(["name"]),
  subcategory: pick(["name"]),
  type: asIs,
  operation: asIs,
  third_level_name: asIs,
  is_publish: asIs,
  confidential: asIs,
  has_price_drop: asIs,
  url: asIs,
  title: asIs,
  updated_at: asIs,
  created_at: asIs,
  address: pick([
    "street",
    "street_number",
    "province",
    "city",
    "neighborhood",
    "latitude",
    "longitude",
  ]),
  product: pick(["name", "init_date", "number_photos"]),
  real_estate: asIs,
  price: (value) =>
    isObject(value)
      ? {
          ...(pick(["currency", "amount"])(value) as { [key: string]: Json }),
          original: pick(["currency", "amount", "expenses"])(
            value.original ?? null,
          ),
        }
      : null,
  multimedia: carouselCount,
  features_first: listOf(pick(["slug", "value"])),
  features_second: listOf((group) =>
    isObject(group)
      ? {
          title: group.title ?? null,
          data: listOf(pick(["label", "value"]))(group.data ?? null),
        }
      : null,
  ),
  business_data: publisher("type", "name"),
  metadata: pick(["type_of_advertiser"]),
};

/** La tarjeta de `/api/search`: sin descripción ni datos del usuario. */
const LAVOZ_CARD_KEEP: Readonly<Record<string, (value: Json) => Json>> = {
  id: asIs,
  initial_order: asIs,
  publish_date: asIs,
  url: asIs,
  title: asIs,
  subcategory: pick(["name", "node_type"]),
  third_level: pick(["name"]),
  price: pick(["currency", "amount"]),
  address: pick(["province", "city", "neighborhood", "latitude", "longitude"]),
  user: publisher("role_name", "trade_name"),
  products: pick(["highlight"]),
  real_estate: pick([
    "number_bedrooms",
    "number_bathrooms",
    "total_area",
    "apt_credit",
    "apt_deed",
  ]),
  multimedia: (value) => {
    const reduced = carouselCount(value);
    // La tarjeta guarda la cuenta; el carrusel sólo vale como cuenta en la ficha.
    return isObject(reduced) && isObject(reduced.images ?? null)
      ? {
          images: { count: (reduced.images as { count?: Json }).count ?? null },
        }
      : null;
  },
};

const FLIGHT_KEY = "next-flight";
const FLIGHT_PREFIX = "self.__next_f.push(";

function balancedAt(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

/**
 * La Voz. La ficha queda como un payload RSC de una sola fila con el aviso
 * reducido; el listado, como la respuesta de `/api/search` de su página con
 * sus tarjetas reducidas y `meta`. La consulta de la URL se conserva: son los
 * filtros del owner y el número de página, que el adapter compara.
 */
function reduceLavoz(document: PortalDocument): PortalDocument {
  const url = new URL(document.url);
  const detail =
    /^\/avisos\/inmuebles\/[a-z-]+\/([1-9][0-9]{0,11})(?:\/[a-z0-9-]+)?$/u.exec(
      url.pathname,
    );
  if (detail !== null) {
    const state = document.embeddedStates[FLIGHT_KEY];
    if (typeof state !== "string")
      throw new CorpusReductionError("state_missing");
    let scripts: Json;
    try {
      scripts = JSON.parse(state) as Json;
    } catch {
      throw new CorpusReductionError("state_not_json");
    }
    if (!Array.isArray(scripts))
      throw new CorpusReductionError("state_not_object");
    let flight = "";
    for (const script of scripts) {
      if (typeof script !== "string") continue;
      const text = script.trim().replace(/;$/u, "");
      if (!text.startsWith(FLIGHT_PREFIX) || !text.endsWith(")")) continue;
      const chunk = JSON.parse(text.slice(FLIGHT_PREFIX.length, -1)) as Json;
      if (
        Array.isArray(chunk) &&
        chunk[0] === 1 &&
        typeof chunk[1] === "string"
      )
        flight += chunk[1];
    }
    const needle = `{"id":${detail[1]},`;
    let listing: Json = null;
    for (
      let at = flight.indexOf(needle);
      at !== -1 && listing === null;
      at = flight.indexOf(needle, at + 1)
    ) {
      const text = balancedAt(flight, at);
      if (text === null) continue;
      const parsed = JSON.parse(text) as Json;
      if (isObject(parsed) && "created_at" in parsed) listing = parsed;
    }
    if (listing === null) throw new CorpusReductionError("no_listing_response");
    const reduced = reduceListing(listing, LAVOZ_DETAIL_KEEP);
    const row = `a:${JSON.stringify(reduced)}\n`;
    return {
      url: `${url.origin}${url.pathname}`,
      capturedAt: document.capturedAt,
      embeddedStates: {
        [FLIGHT_KEY]: JSON.stringify([
          `${FLIGHT_PREFIX}${JSON.stringify([1, row])})`,
        ]),
      },
      jsonLd: [],
    };
  }

  const responses = (document.fetched ?? []).flatMap((response) => {
    if (!URL.canParse(response.url)) return [];
    const requested = new URL(response.url);
    if (requested.origin !== url.origin || requested.pathname !== "/api/search")
      return [];
    let body: Json;
    try {
      body = JSON.parse(response.body) as Json;
    } catch {
      return [];
    }
    const results =
      isObject(body) && isObject(body.data ?? null)
        ? ((body.data as { [key: string]: Json }).results ?? null)
        : null;
    if (!isObject(results) || !Array.isArray(results.data)) return [];
    const reduced: Json = {
      code: isObject(body) ? (body.code ?? null) : null,
      status: isObject(body) ? (body.status ?? null) : null,
      data: {
        results: {
          data: results.data.map((card) =>
            reduceListing(card, LAVOZ_CARD_KEEP),
          ),
          meta: pick(["current_page", "last_page", "per_page", "total"])(
            results.meta ?? null,
          ),
        },
      },
    };
    // Sólo la ruta y la página: los filtros ya están en la URL del documento.
    const page = requested.searchParams.get("page");
    return [
      {
        url: `${requested.origin}${requested.pathname}${page === null ? "" : `?page=${page}`}`,
        body: JSON.stringify(reduced),
      },
    ];
  });
  if (responses.length === 0)
    throw new CorpusReductionError("no_listing_response");
  return {
    url: `${url.origin}${url.pathname}${url.search}`,
    capturedAt: document.capturedAt,
    embeddedStates: {},
    jsonLd: [],
    fetched: responses,
  };
}

const REDUCERS: Readonly<
  Partial<
    Record<RealEstatePortal, (document: PortalDocument) => PortalDocument>
  >
> = {
  "remax-ar": reduceRemax,
  "lavoz-clasificados": reduceLavoz,
};

/** Reduce una página exportada. Lanza por nombre si no es lo que se espera. */
export function reducePage(exported: ExportedPage): ReducedPage {
  if (exported.exportVersion !== "listing-page-export-1.0.0")
    throw new CorpusReductionError("export_version_unknown");
  const reduce = REDUCERS[exported.source];
  if (reduce === undefined)
    throw new CorpusReductionError("portal_without_reduction");
  return {
    reducer: LISTING_CORPUS_REDUCER_VERSION,
    source: exported.source,
    adapterVersion: exported.adapterVersion,
    document: reduce(exported.document),
  };
}

/** El archivo tal como se congela: JSON estable, dos espacios, salto final. */
export function corpusFileText(page: ReducedPage): string {
  return `${JSON.stringify(page, null, 2)}\n`;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export type CorpusManifestEntry = {
  readonly file: string;
  readonly sha256: string;
  readonly source: RealEstatePortal;
  readonly capturedAt: string;
  readonly reducer: string;
};

export type CorpusManifest = {
  readonly corpus: "listing-capture-corpus";
  readonly entries: readonly CorpusManifestEntry[];
};
