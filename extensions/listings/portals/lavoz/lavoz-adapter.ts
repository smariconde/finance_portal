import { z } from "zod";

import { descriptionSimhash } from "../../../../src/modules/real-estate/domain/description-simhash";
import { listingSaleObject } from "../../../../src/modules/real-estate/domain/sale-object";
import {
  parseListingCapture,
  type Amenity,
  type Condition,
  type LegalFlag,
  type ListingCapture,
  type PageKind,
  type PropertyType,
  type SellerTag,
} from "../../../../src/modules/real-estate/domain/listing-capture";
import { rentalTermsSignal } from "../../../../src/modules/real-estate/domain/rental-terms";
import { listingFeatures } from "../../../../src/modules/real-estate/domain/listing-features";

import {
  boundedInteger,
  coordinate,
  foldedLabel,
  positiveDecimal,
  publishedText,
} from "../normalize";
import {
  PORTAL_FETCH_CAPTURES,
  PORTAL_MATCHES,
  PORTAL_PHOTO_HOSTS,
} from "../portal-matches";
import type { PortalRemoval } from "../../../../src/modules/real-estate/domain/listing-removal-contract";
import type {
  FetchedResponse,
  PortalAdapter,
  PortalDocument,
  PortalReading,
  SkipReason,
} from "../types";

/**
 * Clasificados La Voz (`lavoz-clasificados`), medido por el agente en Brave
 * el 2026-12-18 a 20 s por carga (`F13-04`, primero por dueños directos:
 * 1.575 particulares en 15.865 avisos de venta en la ciudad).
 *
 * Es Next.js con App Router, y las dos páginas se leen distinto:
 *
 * - **Ficha** (`/avisos/inmuebles/<tipo>/<id>/<slug>`): el aviso entero viene
 *   en el payload RSC del documento, repartido en `<script>` sin atributos
 *   `self.__next_f.push([1, "…"])`. Se juntan los textos, se busca el objeto
 *   `{"id":<id>,…}` que trae `created_at` y se lee con un recorrido que
 *   respeta las comillas. Trae dirección con calle y altura, lat/lng, alta,
 *   superficies, antigüedad, piso, cocheras, condición, tipo de anunciante y
 *   catastro (que no se lee).
 * - **Listado** (`/inmuebles/<subrubro>?…`): el documento sólo trae 24 «súper
 *   destacados» de toda la provincia y de cualquier operación; los resultados
 *   de la búsqueda llegan después por `fetch` a `/api/search`, 24 por página,
 *   con `meta.last_page`. Esa respuesta se lee al pasar
 *   (`fetch-capture-1.0.0`): la tarjeta trae descripción completa, precio,
 *   barrio, lat/lng, `user.role_name`, dormitorios, baños y una sola
 *   superficie (`total_area`).
 *
 * Lo medido que decide el mapeo:
 *
 * - El tipo sale del segmento de la URL del aviso: `casa`, `departamento`,
 *   `terreno`, `local`, `cochera`, `oficina`. No hay subrubro PH (el dúplex
 *   es un tipo de unidad de casas); galpones, campos, emprendimientos y
 *   fondos de comercio quedan afuera por nombre. El listado de un subrubro es
 *   `/inmuebles/<plural>` (`terrenos-y-lotes`); un plural que no existe
 *   (`/inmuebles/terrenos`, `/otros`) muestra todo sin filtrar.
 * - «Superficie Total» es el lote en una casa —la descripción de la 5671427
 *   dice «Terreno: 800 m²» y su `total_area` es 800; la de la 5688802 dice
 *   «gran terreno», 656 de total y 166 de cubierta— y la unidad en un
 *   departamento: en una casa o un terreno es `landAreaM2`; en un
 *   departamento, `totalAreaM2`. La cubierta sólo está en la ficha.
 * - «4 Dormitorios o más» es una cota, no un número: `null`.
 * - El precio de la tarjeta es texto con puntos de miles («117.000»), la
 *   moneda `U$S` o `$`, y «a consultar» con moneda vacía es consultar precio.
 * - `publish_date` de la tarjeta es la renovación (casi todo dice «hoy») y no
 *   se lee. La ficha trae `created_at`: su fecha es `publishedAt`.
 * - El `id` crece con el alta, pero el portal no ordena por «más recientes»
 *   (no hay selector; el orden es destaque y renovación), y las cotas de
 *   `listing-age-1.0.0` suponen que la primera página muestra lo nuevo: no se
 *   manda como `portalSequence`.
 * - Particular, Inmobiliaria, Comercio o Desarrollista: el particular es la
 *   etiqueta `owner_direct` y su nombre nunca viaja; los demás son la `agency`.
 * - Alquiler es `operacion=alquiler`; la tarjeta dice «Alquileres».
 * - Bajas: un aviso finalizado sigue sirviéndose con `is_publish: false`
 *   («Aviso Finalizado», `portal_finished`); un id que no existe responde 200
 *   con el `notFound()` de Next (`portal_not_found`). La ficha ignora tipo y
 *   slug de la URL —el 5300000 pedido como casa era un camión—, así que la
 *   baja va por la URL del propio aviso y sólo si es de inmuebles.
 *
 * `1.1.0` (`F15-16`) manda `rentalTerms` en un alquiler: temporario, amoblado o
 * sin muebles (`rental-terms-1.0.0`), leído en el título y la descripción, que
 * la tarjeta trae entera.
 */
export const LAVOZ_ADAPTER_VERSION = "lavoz-next-1.1.0";

const ORIGIN = "https://clasificados.lavoz.com.ar";
const SEARCH_API = PORTAL_FETCH_CAPTURES["lavoz-clasificados"].paths[0];
const FLIGHT_KEY = "next-flight";
const FLIGHT_PREFIX = "self.__next_f.push(";
const NOT_FOUND_MARK = "NEXT_HTTP_ERROR_FALLBACK;404";
const DETAIL_PATH =
  /^\/avisos\/inmuebles\/([a-z-]+)\/([1-9][0-9]{0,11})(?:\/([a-z0-9-]+))?$/u;
const SEARCH_PATH = /^\/inmuebles\/[a-z-]+$/u;
const LISTING_URL =
  /^https:\/\/clasificados\.lavoz\.com\.ar\/avisos\/inmuebles\/([a-z-]+)\/([1-9][0-9]{0,11})\/[a-z0-9-]+$/u;

const PROPERTY_TYPES: Readonly<Record<string, PropertyType>> = {
  casa: "house",
  departamento: "apartment",
  terreno: "land",
  // Medidos el 2026-12-18: /inmuebles/locales, /cocheras y /oficinas.
  local: "retail",
  cochera: "parking",
  oficina: "office",
};

/** Tipos sin ambientes que contar. */
const WITHOUT_ROOMS: ReadonlySet<PropertyType> = new Set(["land", "parking"]);

/** Dónde está «Superficie Total» en el contrato, por tipo (ver arriba). */
const TOTAL_IS_LAND: ReadonlySet<PropertyType> = new Set(["house", "land"]);

const OPERATIONS: Readonly<Record<string, "sale" | "rent">> = {
  venta: "sale",
  alquiler: "rent",
  alquileres: "rent",
};

const PORTAL_CONDITIONS: Readonly<
  Record<string, Exclude<Condition, "unknown">>
> = {
  "a estrenar": "new",
  excelente: "good",
  "muy bueno": "good",
  bueno: "good",
  "a reciclar": "to_renovate",
  "a refaccionar": "to_renovate",
};

const AMENITY_LABELS: readonly (readonly [Amenity, RegExp])[] = [
  ["pool", /^(pileta|piscina)\b/u],
  ["gym", /^(gimnasio|gym)\b/u],
  ["sum", /^(sum|salon de usos multiples)\b/u],
  ["security", /^(seguridad|vigilancia)\b/u],
  ["grill", /^(parrilla|parrillero|asador|quincho)\b/u],
  ["elevator", /^ascensor\b/u],
  ["balcony", /^balcon\b/u],
  ["garden", /^(jardin|parque)\b/u],
];

/** Quien publica, como lo nombra el portal. */
const AGENCY_ROLES = new Set(["inmobiliaria", "comercio", "desarrollista"]);
const OWNER_ROLE = "particular";

// ── Payload RSC ─────────────────────────────────────────────────────────────

/** Junta los textos de `self.__next_f.push([1, "…"])` en el orden del documento. */
export function flightOf(state: string | null | undefined): string | null {
  if (typeof state !== "string") return null;
  let scripts: unknown;
  try {
    scripts = JSON.parse(state);
  } catch {
    return null;
  }
  if (!Array.isArray(scripts)) return null;
  let flight = "";
  for (const script of scripts) {
    if (typeof script !== "string") continue;
    const text = script.trim().replace(/;$/u, "");
    if (!text.startsWith(FLIGHT_PREFIX) || !text.endsWith(")")) continue;
    let chunk: unknown;
    try {
      chunk = JSON.parse(text.slice(FLIGHT_PREFIX.length, -1));
    } catch {
      continue;
    }
    if (Array.isArray(chunk) && chunk[0] === 1 && typeof chunk[1] === "string")
      flight += chunk[1];
  }
  return flight === "" ? null : flight;
}

/** El JSON balanceado que empieza en `start`, respetando las comillas. */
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
 * RSC escribe un texto que empieza con `$` como `$$…`; cualquier otro `$…` es
 * una referencia a otra fila, que el adapter no resuelve: queda `undefined` y
 * el esquema rechaza ese campo por nombre.
 */
function unescapeRsc(value: unknown): unknown {
  if (typeof value === "string") {
    if (value.startsWith("$$")) return value.slice(1);
    return value.startsWith("$") ? undefined : value;
  }
  if (Array.isArray(value)) return value.map(unescapeRsc);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        unescapeRsc(item),
      ]),
    );
  return value;
}

/** Los objetos `{"id":<id>,…}` del payload que tienen `created_at`. */
export function detailObjectsIn(flight: string, id: string): unknown[] {
  const found: unknown[] = [];
  const needle = `{"id":${id},`;
  for (
    let at = flight.indexOf(needle);
    at !== -1;
    at = flight.indexOf(needle, at + 1)
  ) {
    const text = balancedAt(flight, at);
    if (text === null) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      continue;
    }
    if (parsed !== null && typeof parsed === "object" && "created_at" in parsed)
      found.push(unescapeRsc(parsed));
  }
  return found;
}

// ── Esquemas: sólo lo que se lee ────────────────────────────────────────────

const nullishText = z.string().nullish();
const labelValue = z.looseObject({ label: nullishText, value: nullishText });
const photoSchema = z.looseObject({
  original: z.looseObject({ url: z.string().nullish() }).nullish(),
});

const addressSchema = z
  .looseObject({
    street: nullishText,
    street_number: z.union([z.string(), z.number()]).nullish(),
    neighborhood: nullishText,
    latitude: z.union([z.string(), z.number()]).nullish(),
    longitude: z.union([z.string(), z.number()]).nullish(),
  })
  .nullish();

const cardSchema = z.looseObject({
  id: z.number().int().positive(),
  url: z.string(),
  title: nullishText,
  body: nullishText,
  third_level: z.looseObject({ name: nullishText }).nullish(),
  price: z
    .looseObject({ currency: nullishText, amount: nullishText })
    .nullish(),
  address: addressSchema,
  user: z
    .looseObject({ role_name: nullishText, trade_name: nullishText })
    .nullish(),
  real_estate: z
    .looseObject({
      number_bedrooms: nullishText,
      number_bathrooms: nullishText,
      total_area: z.union([z.number(), z.string()]).nullish(),
      apt_credit: nullishText,
      apt_deed: nullishText,
    })
    .nullish(),
  multimedia: z
    .looseObject({
      images: z
        .looseObject({
          count: z.number().int().nonnegative().nullish(),
          carousel: z.array(photoSchema).nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

const detailSchema = z.looseObject({
  id: z.number().int().positive(),
  url: z.string(),
  title: nullishText,
  body: nullishText,
  operation: nullishText,
  is_publish: z.boolean().nullish(),
  created_at: nullishText,
  address: addressSchema,
  price: z
    .looseObject({
      currency: nullishText,
      amount: z.union([z.string(), z.number()]).nullish(),
      original: z
        .looseObject({
          currency: nullishText,
          amount: z.number().nullish(),
        })
        .nullish(),
    })
    .nullish(),
  real_estate: z
    .looseObject({ apt_credit: nullishText, apt_deed: nullishText })
    .nullish(),
  multimedia: z
    .looseObject({
      images: z
        .looseObject({ carousel: z.array(photoSchema).nullish() })
        .nullish(),
    })
    .nullish(),
  features_first: z
    .array(z.looseObject({ slug: nullishText, value: nullishText }))
    .nullish(),
  features_second: z
    .array(
      z.looseObject({
        title: nullishText,
        data: z.array(labelValue).nullish(),
      }),
    )
    .nullish(),
  business_data: z
    .looseObject({ type: nullishText, name: nullishText })
    .nullish(),
});

const searchSchema = z.looseObject({
  data: z.looseObject({
    results: z.looseObject({
      data: z.array(z.unknown()),
      meta: z.looseObject({
        current_page: z.number().int().positive(),
        last_page: z.number().int().nonnegative(),
      }),
    }),
  }),
});

// ── Lecturas de texto ───────────────────────────────────────────────────────

/**
 * «117.000», «30.000.000», «63.000,50», «1650»: puntos de miles, coma
 * decimal. «12.34» no es ninguna de las dos cosas: `null`.
 */
export function argentineAmount(
  text: string | null | undefined,
): number | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!/^(?:[0-9]{1,3}(?:\.[0-9]{3})*|[0-9]+)(?:,[0-9]{1,2})?$/u.test(trimmed))
    return null;
  return Number(trimmed.replaceAll(".", "").replace(",", "."));
}

/** «3 Dormitorios», «1 Baño»: el número; «4 … o más» es una cota, `null`. */
function countLabel(
  text: string | null | undefined,
  noun: RegExp,
): number | null {
  if (typeof text !== "string") return null;
  const match = new RegExp(`^([0-9]{1,2}) ${noun.source}$`, "u").exec(
    foldedLabel(text),
  );
  return match === null ? null : Number(match[1]);
}

const BEDROOMS = /dormitorios?/u;
const BATHROOMS = /banos?/u;

function currencyOf(text: string | null | undefined): "USD" | "ARS" | null {
  if (text === "U$S" || text === "USD") return "USD";
  if (text === "$" || text === "ARS") return "ARS";
  return null;
}

function numberOf(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !/^-?[0-9]+(?:\.[0-9]+)?$/u.test(value))
    return null;
  return Number(value);
}

function yes(value: string | null | undefined): boolean {
  return typeof value === "string" && foldedLabel(value) === "si";
}

/** La foto del aviso en la medida de la tarjeta y la ficha, o `null`. */
export function lavozPhotoUrl(original: string): string | null {
  const match =
    /^https:\/\/cdncla\.lavoz\.com\.ar\/avisos\/(aviso_[a-z_]+\/[0-9]+\/[A-Za-z0-9_-]+\.(?:webp|jpg|jpeg|png))$/u.exec(
      original,
    );
  return match === null
    ? null
    : `https://${PORTAL_PHOTO_HOSTS["lavoz-clasificados"][0]}/resizeImage/800x450/avisos/${match[1]}`;
}

export const MAX_PHOTOS = 5;

function photoUrlsOf(
  carousel: readonly z.infer<typeof photoSchema>[] | null | undefined,
): readonly string[] {
  return (carousel ?? [])
    .map((photo) =>
      typeof photo.original?.url === "string"
        ? lavozPhotoUrl(photo.original.url)
        : null,
    )
    .filter((url): url is string => url !== null)
    .slice(0, MAX_PHOTOS);
}

function amenitiesOf(values: readonly string[]): Amenity[] {
  const found = new Set<Amenity>();
  for (const value of values) {
    const folded = foldedLabel(value);
    for (const [amenity, pattern] of AMENITY_LABELS)
      if (pattern.test(folded)) found.add(amenity);
  }
  return [...found].sort();
}

// ── Del aviso al contrato ───────────────────────────────────────────────────

type Mapped =
  | { readonly ok: true; readonly capture: ListingCapture }
  | { readonly ok: false; readonly reason: SkipReason };

/** Lo que tarjeta y ficha dicen igual, ya leído de su forma propia. */
type Common = {
  readonly id: number;
  readonly url: string;
  readonly title: string | null;
  readonly body: string | null;
  readonly operation: string | null | undefined;
  readonly currency: string | null | undefined;
  readonly amount: number | null;
  readonly onRequest: boolean;
  readonly address: z.infer<typeof addressSchema>;
  readonly role: string | null;
  readonly agencyName: string | null | undefined;
  readonly totalArea: number | null;
  readonly portalLegalFlags: readonly LegalFlag[];
  readonly portalConditions: readonly Exclude<Condition, "unknown">[];
  readonly photos: readonly z.infer<typeof photoSchema>[] | null | undefined;
  readonly photoCount: number;
};

function mapCommon(
  common: Common,
  pageKind: PageKind,
  capturedAt: string,
  detail: {
    readonly coveredArea: number | null;
    readonly bedrooms: number | null;
    readonly bathrooms: number | null;
    readonly parkingSpaces: number | null;
    readonly ageYears: number | null;
    readonly floor: number | null;
    readonly amenities: Amenity[];
    readonly addressDeclared: string | null;
    readonly publishedAt: string | null;
  },
): Mapped {
  const urlMatch = LISTING_URL.exec(common.url);
  if (urlMatch === null || urlMatch[2] !== String(common.id))
    return { ok: false, reason: "url_invalid" };
  const propertyType = PROPERTY_TYPES[urlMatch[1]];
  if (propertyType === undefined)
    return { ok: false, reason: "property_type_unmapped" };
  const operation = OPERATIONS[foldedLabel(common.operation ?? "")];
  if (operation === undefined)
    return { ok: false, reason: "operation_unmapped" };

  const priceCurrency = common.onRequest ? null : currencyOf(common.currency);
  const priceAmount = common.onRequest ? null : positiveDecimal(common.amount);
  if (!common.onRequest && priceCurrency === null)
    return { ok: false, reason: "currency_unmapped" };
  if (!common.onRequest && priceAmount === null)
    return { ok: false, reason: "price_missing" };

  const latitude = coordinate(numberOf(common.address?.latitude), 90);
  const longitude = coordinate(numberOf(common.address?.longitude), 180);
  const located =
    latitude !== null &&
    longitude !== null &&
    !(latitude === "0" && longitude === "0");

  const withoutRooms = WITHOUT_ROOMS.has(propertyType);
  const features = listingFeatures({
    propertyType,
    texts: [common.title, common.body],
    portalConditions: common.portalConditions,
    portalLegalFlags: common.portalLegalFlags,
  });
  const role = foldedLabel(common.role ?? "");
  const sellerTags: SellerTag[] = [
    ...new Set<SellerTag>([
      ...(role === OWNER_ROLE ? (["owner_direct"] as const) : []),
      ...features.sellerTags,
    ]),
  ].sort();
  // Sin descripción (una tarjeta que no la trajo), como en Remax: el título
  // sólo suma; con ella, la tarjeta lee lo mismo que la ficha.
  const fullText = pageKind === "listing_detail" || common.body !== null;
  const saleObject = listingSaleObject(common.title, [common.body]);
  const rentalTerms = rentalTermsSignal([common.title, common.body]);
  const total = positiveDecimal(common.totalArea);
  const photoUrls = photoUrlsOf(common.photos);

  const capture = {
    source: "lavoz-clasificados",
    externalId: String(common.id),
    canonicalUrl: common.url,
    pageKind,
    parseBasis: "embedded_state",
    operation,
    propertyType,
    priceAmount,
    priceStatus: common.onRequest ? "on_request" : "published",
    priceCurrency,
    // Las expensas no traen moneda propia: no se leen.
    expensesAmount: null,
    expensesCurrency: null,
    // Decisión del owner (2026-12-18): sin cubierta publicada, un departamento
    // (o todo lo que no es casa ni terreno) toma la total; en una casa la total
    // es el lote y nunca la reemplaza.
    coveredAreaM2:
      positiveDecimal(detail.coveredArea) ??
      (TOTAL_IS_LAND.has(propertyType) ? null : total),
    totalAreaM2: TOTAL_IS_LAND.has(propertyType) ? null : total,
    landAreaM2: TOTAL_IS_LAND.has(propertyType) ? total : null,
    rooms: null,
    bedrooms: withoutRooms ? null : detail.bedrooms,
    bathrooms: withoutRooms ? null : detail.bathrooms,
    parkingSpaces: detail.parkingSpaces,
    ageYears: detail.ageYears,
    floor: detail.floor,
    amenities: detail.amenities,
    condition: features.condition,
    legalFlags: [...features.legalFlags],
    addressDeclared: detail.addressDeclared,
    neighborhood: publishedText(common.address?.neighborhood, 120),
    latitude: located ? latitude : null,
    longitude: located ? longitude : null,
    agency: AGENCY_ROLES.has(role)
      ? publishedText(common.agencyName, 200)
      : null,
    publishedAt: detail.publishedAt,
    descriptionSimhash: descriptionSimhash(common.body),
    photoDhashes: [],
    photoCount: Math.min(common.photoCount, 999),
    portalSequence: null,
    ...(fullText ? { saleObject } : saleObject === null ? {} : { saleObject }),
    ...(fullText || sellerTags.length > 0 ? { sellerTags } : {}),
    ...(operation === "rent" && (fullText || rentalTerms !== null)
      ? { rentalTerms }
      : {}),
    ...(photoUrls[0] === undefined ? {} : { coverPhotoUrl: photoUrls[0] }),
    capturedAt,
  };

  const checked = parseListingCapture(capture);
  if (!checked.ok) {
    const first = checked.rejection.issues[0]?.split(":")[0] ?? "$";
    return { ok: false, reason: `contract_rejected:${first}` };
  }
  return { ok: true, capture: checked.capture };
}

function fieldReason(error: z.ZodError): SkipReason {
  const field = error.issues[0]?.path[0];
  return `field_invalid:${typeof field === "string" ? field : "$"}`;
}

export function mapLavozCard(input: unknown, capturedAt: string): Mapped {
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: fieldReason(parsed.error) };
  const raw = parsed.data;
  const onRequest =
    foldedLabel(raw.price?.amount ?? "") === "a consultar" &&
    (raw.price?.currency ?? "") === "";
  const real = raw.real_estate;
  return mapCommon(
    {
      id: raw.id,
      url: raw.url,
      title: raw.title ?? null,
      body: raw.body ?? null,
      operation: raw.third_level?.name,
      currency: raw.price?.currency,
      amount: argentineAmount(raw.price?.amount),
      onRequest,
      address: raw.address,
      role: raw.user?.role_name ?? null,
      agencyName: raw.user?.trade_name,
      totalArea: numberOf(real?.total_area),
      portalLegalFlags: [
        ...(yes(real?.apt_credit) ? (["credit_eligible"] as const) : []),
        ...(yes(real?.apt_deed) ? (["deed"] as const) : []),
      ],
      portalConditions: [],
      photos: raw.multimedia?.images?.carousel,
      photoCount: raw.multimedia?.images?.count ?? 0,
    },
    "search_result",
    capturedAt,
    {
      coveredArea: null,
      bedrooms: countLabel(real?.number_bedrooms, BEDROOMS),
      bathrooms: countLabel(real?.number_bathrooms, BATHROOMS),
      parkingSpaces: null,
      ageYears: null,
      floor: null,
      amenities: [],
      addressDeclared: null,
      publishedAt: null,
    },
  );
}

export function mapLavozDetail(input: unknown, capturedAt: string): Mapped {
  const parsed = detailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: fieldReason(parsed.error) };
  const raw = parsed.data;
  if (raw.is_publish === false)
    return { ok: false, reason: "status_not_published" };

  const first = new Map<string, string>();
  for (const item of raw.features_first ?? [])
    if (typeof item.slug === "string" && typeof item.value === "string")
      first.set(item.slug, item.value);
  const second = new Map<string, string>();
  const unlabeled: string[] = [];
  for (const group of raw.features_second ?? [])
    for (const item of group.data ?? []) {
      if (typeof item.value !== "string") continue;
      if (typeof item.label === "string")
        second.set(foldedLabel(item.label), item.value);
      else unlabeled.push(item.value);
    }

  const condition =
    PORTAL_CONDITIONS[foldedLabel(second.get("condicion de inmueble") ?? "")];
  const age = /^([0-9]{1,3}) anos?$/u.exec(
    foldedLabel(first.get("antiguedad") ?? ""),
  );
  const created = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T/u.exec(raw.created_at ?? "");
  const street = publishedText(raw.address?.street, 200);
  const number = publishedText(
    raw.address?.street_number === undefined ||
      raw.address?.street_number === null
      ? null
      : String(raw.address.street_number),
    20,
  );
  const amount =
    raw.price?.original?.amount ??
    (typeof raw.price?.amount === "number"
      ? raw.price.amount
      : argentineAmount(raw.price?.amount));
  const currency = raw.price?.original?.currency ?? raw.price?.currency;
  const onRequest = amount === null && (currency ?? "") === "";
  const integer = (text: string | undefined, min: number, max: number) =>
    text !== undefined && /^-?[0-9]{1,4}$/u.test(text.trim())
      ? boundedInteger(Number(text.trim()), min, max)
      : null;
  const real = raw.real_estate;

  return mapCommon(
    {
      id: raw.id,
      url: raw.url,
      title: raw.title ?? null,
      body: raw.body ?? null,
      operation: raw.operation,
      currency,
      amount,
      onRequest,
      address: raw.address,
      role: raw.business_data?.type ?? null,
      agencyName: raw.business_data?.name,
      totalArea: argentineAmount(first.get("superficie-total-m2")),
      portalLegalFlags: [
        ...(yes(real?.apt_credit) ? (["credit_eligible"] as const) : []),
        ...(yes(real?.apt_deed) || yes(first.get("apto-escritura"))
          ? (["deed"] as const)
          : []),
      ],
      portalConditions: condition === undefined ? [] : [condition],
      photos: raw.multimedia?.images?.carousel,
      photoCount: (raw.multimedia?.images?.carousel ?? []).length,
    },
    "listing_detail",
    capturedAt,
    {
      coveredArea: argentineAmount(second.get("superficie cubierta m2")),
      bedrooms: countLabel(first.get("cantidad-de-dormitorios"), BEDROOMS),
      bathrooms: countLabel(first.get("cantidad-de-banos"), BATHROOMS),
      parkingSpaces: integer(second.get("cantidad de cocheras"), 0, 999),
      ageYears: age === null ? null : boundedInteger(Number(age[1]), 0, 300),
      floor: integer(second.get("piso numero"), -5, 200),
      amenities: amenitiesOf(unlabeled),
      addressDeclared:
        street === null
          ? null
          : number === null
            ? street
            : `${street} ${number}`,
      publishedAt: created === null ? null : created[1],
    },
  );
}

// ── Páginas ─────────────────────────────────────────────────────────────────

function pageKindOf(url: URL): PageKind | null {
  if (url.origin !== ORIGIN) return null;
  const path = url.pathname.replace(/\/+$/u, "");
  if (DETAIL_PATH.test(path)) return "listing_detail";
  if (SEARCH_PATH.test(path)) return "search_result";
  return null;
}

/** La página que pide el documento: `page` desde 1, sin ella la 1. */
function documentPage(url: URL): number {
  const raw = url.searchParams.get("page");
  return raw !== null && /^[1-9][0-9]{0,3}$/u.test(raw) ? Number(raw) : 1;
}

/** La respuesta de `/api/search` de esta página, la última que llegó. */
function searchResponseFor(
  url: URL,
  fetched: readonly FetchedResponse[],
): z.infer<typeof searchSchema> | null {
  const page = documentPage(url);
  for (const response of [...fetched].reverse()) {
    if (!URL.canParse(response.url)) continue;
    const requested = new URL(response.url);
    if (requested.origin !== ORIGIN || requested.pathname !== SEARCH_API)
      continue;
    let body: unknown;
    try {
      body = JSON.parse(response.body);
    } catch {
      continue;
    }
    const parsed = searchSchema.safeParse(body);
    if (!parsed.success) continue;
    if (parsed.data.data.results.meta.current_page !== page) continue;
    return parsed.data;
  }
  return null;
}

/**
 * Una búsqueda de La Voz: los filtros como los eligió el owner, ordenados y
 * sin `page`. No hay orden por «más recientes» que fijar.
 */
function normalizeSearch(raw: string): string | null {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (pageKindOf(url) !== "search_result") return null;
  const params = new URLSearchParams(url.search);
  params.delete("page");
  params.sort();
  const query = params.toString();
  return `${ORIGIN}${url.pathname.replace(/\/+$/u, "")}${query === "" ? "" : `?${query}`}`;
}

/** La página `page` (desde 0) de una búsqueda: el portal cuenta desde 1. */
function searchPageUrl(search: string, page: number): string {
  const url = new URL(search);
  url.searchParams.set("page", String(page + 1));
  url.searchParams.sort();
  return url.toString();
}

const CITY = "ciudad%5B0%5D=cordoba&operacion=venta&provincia%5B0%5D=cordoba";
const CITY_RENT =
  "ciudad%5B0%5D=cordoba&operacion=alquiler&provincia%5B0%5D=cordoba";
const OWNER = "tipo-de-vendedor=particular";

/**
 * Primero los particulares (orden del owner, 2026-12-18): 670 casas, 551
 * departamentos y los terrenos en venta en la ciudad. Después cada subrubro
 * entero (terrenos 1.875, 79 páginas), los alquileres (4.313 departamentos,
 * 180 páginas), que dan la banda de renta. Todo medido el mismo día.
 */
const DEFAULT_SEARCHES = [
  `${ORIGIN}/inmuebles/casas?${CITY}&${OWNER}`,
  `${ORIGIN}/inmuebles/departamentos?${CITY}&${OWNER}`,
  `${ORIGIN}/inmuebles/terrenos-y-lotes?${CITY}&${OWNER}`,
  `${ORIGIN}/inmuebles/casas?${CITY}`,
  `${ORIGIN}/inmuebles/departamentos?${CITY}`,
  `${ORIGIN}/inmuebles/terrenos-y-lotes?${CITY}`,
  `${ORIGIN}/inmuebles/departamentos?${CITY_RENT}`,
  `${ORIGIN}/inmuebles/casas?${CITY_RENT}`,
].map((search) => normalizeSearch(search)!);

/**
 * Lo que cambia poco, por turnos: locales (667), cocheras (381) y oficinas
 * (472) en venta y, desde `F15-20`, cocheras y locales en alquiler. Con 30
 * cocheras en alquiler el caso de la playa deja el alquiler declarado y usa el
 * de avisos reales; los locales se guardan para medir su renta, y hoy ningún
 * caso los lee.
 */
const TURN_SEARCHES = [
  `${ORIGIN}/inmuebles/cocheras?${CITY_RENT}`,
  `${ORIGIN}/inmuebles/locales?${CITY_RENT}`,
  `${ORIGIN}/inmuebles/cocheras?${CITY}`,
  `${ORIGIN}/inmuebles/locales?${CITY}`,
  `${ORIGIN}/inmuebles/oficinas?${CITY}`,
].map((search) => normalizeSearch(search)!);

function readyWhen(url: URL, fetched: readonly FetchedResponse[]): boolean {
  if (pageKindOf(url) !== "search_result") return true;
  return searchResponseFor(url, fetched) !== null;
}

function collect(
  listings: readonly unknown[],
  map: (listing: unknown) => Mapped,
): {
  readonly captures: ListingCapture[];
  readonly skipped: Record<SkipReason, number>;
} {
  const captures: ListingCapture[] = [];
  const skipped: Record<SkipReason, number> = {};
  const seen = new Set<string>();
  for (const listing of listings) {
    const mapped = map(listing);
    if (!mapped.ok) {
      skipped[mapped.reason] = (skipped[mapped.reason] ?? 0) + 1;
      continue;
    }
    if (seen.has(mapped.capture.externalId)) {
      skipped.repeated_on_page = (skipped.repeated_on_page ?? 0) + 1;
      continue;
    }
    seen.add(mapped.capture.externalId);
    captures.push(mapped.capture);
  }
  return { captures, skipped };
}

/** Los avisos en bruto de la página, con la forma de su base. */
function rawListings(document: PortalDocument):
  | { readonly kind: "detail"; readonly listing: unknown }
  | {
      readonly kind: "search";
      readonly listings: readonly unknown[];
      readonly lastPage: number;
    }
  | { readonly kind: "not_found"; readonly canonicalUrl: string }
  | { readonly kind: "none" }
  | { readonly kind: "rejected"; readonly reason: string } {
  const url = URL.canParse(document.url) ? new URL(document.url) : null;
  const pageKind = url === null ? null : pageKindOf(url);
  if (pageKind === null) return { kind: "none" };
  if (pageKind === "listing_detail") {
    const id = DETAIL_PATH.exec(url!.pathname.replace(/\/+$/u, ""))![2];
    const flight = flightOf(document.embeddedStates[FLIGHT_KEY]);
    if (flight === null)
      return { kind: "rejected", reason: "embedded_state_missing" };
    const objects = detailObjectsIn(flight, id);
    // Un id que no existe: Next responde 200 con su `notFound()` («Página no
    // encontrada»), que deja esta marca en el payload y ningún aviso.
    if (objects.length === 0 && flight.includes(NOT_FOUND_MARK))
      return {
        kind: "not_found",
        canonicalUrl: `${ORIGIN}${url!.pathname.replace(/\/+$/u, "")}`,
      };
    if (objects.length === 0)
      return { kind: "rejected", reason: "detail_object_missing" };
    return { kind: "detail", listing: objects[0] };
  }
  const response = searchResponseFor(url!, document.fetched ?? []);
  if (response === null)
    return { kind: "rejected", reason: "search_response_missing" };
  return {
    kind: "search",
    listings: response.data.results.data,
    lastPage: response.data.results.meta.last_page,
  };
}

/**
 * «Aviso Finalizado» (medido el 2026-12-18): la ficha sigue sirviendo el aviso
 * con `is_publish: false`. La baja viaja por la URL del propio aviso, que la
 * ficha trae aunque se la pida con otro tipo o slug, y sólo si es de inmuebles:
 * el id 5300000 pedido como casa era un camión.
 */
function finishedListing(
  listing: unknown,
  capturedAt: string,
): PortalRemoval | null {
  const parsed = z
    .looseObject({ url: z.string(), is_publish: z.literal(false) })
    .safeParse(listing);
  if (!parsed.success || !LISTING_URL.test(parsed.data.url)) return null;
  const type = LISTING_URL.exec(parsed.data.url)![1];
  if (PROPERTY_TYPES[type] === undefined) return null;
  return {
    source: "lavoz-clasificados",
    canonicalUrl: parsed.data.url,
    evidence: "portal_finished",
    observedAt: capturedAt,
  };
}

function read(document: PortalDocument): PortalReading {
  const raw = rawListings(document);
  if (raw.kind === "none") return { kind: "not_a_listing_page" };
  if (raw.kind === "rejected") return raw;
  if (raw.kind === "not_found")
    return LISTING_URL.test(raw.canonicalUrl)
      ? {
          kind: "removed",
          removal: {
            source: "lavoz-clasificados",
            canonicalUrl: raw.canonicalUrl,
            evidence: "portal_not_found",
            observedAt: document.capturedAt,
          },
        }
      : { kind: "rejected", reason: "detail_object_missing" };
  if (raw.kind === "detail") {
    const finished = finishedListing(raw.listing, document.capturedAt);
    if (finished !== null) return { kind: "removed", removal: finished };
    const { captures, skipped } = collect([raw.listing], (listing) =>
      mapLavozDetail(listing, document.capturedAt),
    );
    if (captures.length === 0)
      return {
        kind: "rejected",
        reason: Object.keys(skipped)[0] ?? "detail_unreadable",
      };
    return {
      kind: "captures",
      pageKind: "listing_detail",
      parseBasis: "embedded_state",
      captures,
      skipped,
      searchPages: null,
    };
  }
  const { captures, skipped } = collect(raw.listings, (listing) =>
    mapLavozCard(listing, document.capturedAt),
  );
  const search = normalizeSearch(document.url);
  return {
    kind: "captures",
    pageKind: "search_result",
    parseBasis: "embedded_state",
    captures,
    skipped,
    searchPages: search === null ? null : { search, pageCount: raw.lastPage },
  };
}

function readPhotos(
  document: PortalDocument,
): Readonly<Record<string, readonly string[]>> {
  const reading = read(document);
  if (reading.kind !== "captures") return {};
  const raw = rawListings(document);
  const listings =
    raw.kind === "detail"
      ? [raw.listing]
      : raw.kind === "search"
        ? raw.listings
        : [];
  const wanted = new Set(reading.captures.map((capture) => capture.externalId));
  const photos: Record<string, readonly string[]> = {};
  for (const listing of listings) {
    const parsed = z
      .looseObject({
        id: z.number(),
        multimedia: z
          .looseObject({
            images: z
              .looseObject({ carousel: z.array(photoSchema).nullish() })
              .nullish(),
          })
          .nullish(),
      })
      .safeParse(listing);
    if (!parsed.success) continue;
    const externalId = String(parsed.data.id);
    if (!wanted.has(externalId)) continue;
    const urls = photoUrlsOf(parsed.data.multimedia?.images?.carousel);
    if (urls.length > 0) photos[externalId] = urls;
  }
  return photos;
}

export const lavozAdapter: PortalAdapter = {
  sourceId: "lavoz-clasificados",
  version: LAVOZ_ADAPTER_VERSION,
  matches: PORTAL_MATCHES["lavoz-clasificados"],
  photoHosts: PORTAL_PHOTO_HOSTS["lavoz-clasificados"],
  // Ningún `<script>` con id: el estado es el payload RSC, por prefijo.
  embeddedStateSelectors: [],
  embeddedStateScripts: [{ key: FLIGHT_KEY, prefix: FLIGHT_PREFIX }],
  fetchCaptures: PORTAL_FETCH_CAPTURES["lavoz-clasificados"].paths,
  readyWhen,
  challengeSelectors: [
    "#challenge-form",
    "#cf-challenge-running",
    "iframe[src*='challenges.cloudflare.com']",
  ],
  fields: {
    externalId: {
      basis: "embedded_state",
      path: "id numérico (ficha: payload RSC; tarjeta: /api/search)",
    },
    canonicalUrl: {
      basis: "embedded_state",
      path: "url (https://clasificados.lavoz.com.ar/avisos/inmuebles/<tipo>/<id>/<slug>)",
    },
    operation: {
      basis: "embedded_state",
      path: "ficha operation · tarjeta third_level.name",
    },
    propertyType: {
      basis: "embedded_state",
      path: "segmento <tipo> de url: casa, departamento, terreno, local, cochera, oficina",
    },
    priceAmount: {
      basis: "embedded_state",
      path: "ficha price.original.amount · tarjeta price.amount («117.000»)",
    },
    priceStatus: {
      basis: "embedded_state",
      path: "price.amount «a consultar» con moneda vacía",
    },
    priceCurrency: {
      basis: "embedded_state",
      path: "price.currency (U$S, $)",
    },
    expensesAmount: {
      absent: "ambiguous",
      note: "price.original.expenses no trae moneda",
    },
    expensesCurrency: {
      absent: "ambiguous",
      note: "las expensas no traen moneda",
    },
    coveredAreaM2: {
      basis: "embedded_state",
      path: "features_second «Superficie Cubierta m2» (sólo ficha); sin ella, «Superficie Total» fuera de casas y terrenos",
    },
    totalAreaM2: {
      basis: "embedded_state",
      path: "«Superficie Total» / total_area en departamentos",
    },
    landAreaM2: {
      basis: "embedded_state",
      path: "«Superficie Total» / total_area en casas y terrenos (es el lote)",
    },
    rooms: { absent: "not_published", note: "el portal no publica ambientes" },
    bedrooms: {
      basis: "embedded_state",
      path: "«Cantidad de Dormitorios» / real_estate.number_bedrooms («o más» es null)",
    },
    bathrooms: {
      basis: "embedded_state",
      path: "«Cantidad de Baños» / real_estate.number_bathrooms",
    },
    parkingSpaces: {
      basis: "embedded_state",
      path: "features_second «Cantidad de Cocheras» (sólo ficha)",
    },
    ageYears: {
      basis: "embedded_state",
      path: "features_first antiguedad («19 años», sólo ficha)",
    },
    floor: {
      basis: "embedded_state",
      path: "features_second «Piso Número» (sólo ficha)",
    },
    amenities: {
      basis: "embedded_state",
      path: "features_second, valores sin rótulo (sólo ficha)",
    },
    condition: {
      basis: "embedded_state",
      path: "«Condición de Inmueble» + título y descripción",
    },
    legalFlags: {
      basis: "embedded_state",
      path: "apt_credit, apt_deed, «apto-escritura» + texto",
    },
    addressDeclared: {
      basis: "embedded_state",
      path: "address.street + street_number (sólo ficha)",
    },
    neighborhood: { basis: "embedded_state", path: "address.neighborhood" },
    latitude: { basis: "embedded_state", path: "address.latitude" },
    longitude: { basis: "embedded_state", path: "address.longitude" },
    agency: {
      basis: "embedded_state",
      path: "Inmobiliaria o Comercio: ficha business_data.name · tarjeta user.trade_name; un particular, nunca",
    },
    publishedAt: {
      basis: "embedded_state",
      path: "created_at de la ficha (publish_date de la tarjeta es la renovación)",
    },
    descriptionSimhash: {
      basis: "embedded_state",
      path: "body (completo en ficha y tarjeta)",
    },
    photoDhashes: {
      basis: "embedded_state",
      path: "multimedia.images.carousel[].original.url → resizeImage/800x450, dHash en el service worker",
    },
    photoCount: {
      basis: "embedded_state",
      path: "ficha carousel.length · tarjeta images.count",
    },
    portalSequence: {
      absent: "ambiguous",
      note: "el id crece con el alta pero el portal no ordena por «más recientes»: listing-age no puede acotar",
    },
    saleObject: {
      basis: "embedded_state",
      path: "title + body (sale-object-1.0.0)",
    },
    coverPhotoUrl: {
      basis: "embedded_state",
      path: "carousel[0].original.url → resizeImage/800x450",
    },
    sellerTags: {
      basis: "embedded_state",
      path: "role «Particular» → owner_direct + title y body (listing-features-1.1.0)",
    },
    rentalTerms: {
      basis: "embedded_state",
      path: "title + body de un alquiler (rental-terms-1.0.0)",
    },
  },
  pageKindOf,
  normalizeSearch,
  searchPageUrl,
  defaultSearches: DEFAULT_SEARCHES,
  turnSearches: TURN_SEARCHES,
  read,
  readPhotos,
};
