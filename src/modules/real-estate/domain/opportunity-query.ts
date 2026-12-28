import { z } from "zod";

import { BEST_USE_KINDS } from "./best-use";
import { PROPERTY_TYPES, REAL_ESTATE_PORTAL_IDS } from "./listing-capture";
import { LOCATION_TIERS, type LocationTier } from "./location-tier";
import {
  NO_FILTER,
  OPPORTUNITY_SORT_KEYS,
  type OpportunityFilter,
  type OpportunityReadingKind,
  type OpportunitySort,
  type OpportunitySortKey,
} from "./opportunity-ranking";

/**
 * La vista de `/inmuebles` leída de la URL (`F13-11`): los filtros, el orden y
 * cómo se mira —tarjetas, tabla o mapa, que leen lo mismo (`F13-31`)—. Esquema
 * cerrado y tolerante: un parámetro que no valida se ignora —nunca rompe la
 * página ni filtra por algo que el owner no pidió—, y un barrio que no está
 * entre los leídos tampoco filtra.
 */
export const FOCUS_CODES = [
  "all",
  "best_use_passes",
  "best_use_almost",
  "best_use_no",
  "best_use_none",
  "attention",
  "since_visit",
  "passing",
  "price_cut",
  "appeared",
  "stale",
  "detail_pending",
] as const;

export type FocusCode = (typeof FOCUS_CODES)[number];

export const OPPORTUNITY_VIEWS = ["cards", "table", "map"] as const;
export type OpportunityView = (typeof OPPORTUNITY_VIEWS)[number];

const single = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const usdSchema = z
  .string()
  .regex(/^\d{1,10}$/u)
  .transform(Number);

const countSchema = z
  .string()
  .regex(/^\d{1,6}$/u)
  .transform(Number);

/** Barrios a la vez: los que entran en una URL sin volverla ilegible. */
export const MAX_BARRIOS = 12;

const listOf = (value: string | string[] | undefined): readonly string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Un rango escrito al revés no deja la lista vacía: se queda con el piso. */
function rangeOf(
  min: { readonly success: boolean; readonly data?: number },
  max: { readonly success: boolean; readonly data?: number },
): readonly [number | null, number | null] {
  const low = min.data ?? null;
  const high = max.data ?? null;
  return [low, low !== null && high !== null && high < low ? null : high];
}

const SORT_PATTERN = new RegExp(
  `^(${OPPORTUNITY_SORT_KEYS.join("|")})-(asc|desc)$`,
  "u",
);

const sortSchema = z
  .string()
  .regex(SORT_PATTERN)
  .transform((value): OpportunitySort => {
    const [key, direction] = value.split("-");
    return {
      key: key as OpportunitySortKey,
      direction: direction as OpportunitySort["direction"],
    };
  });

export type OpportunityQuery = {
  readonly view: OpportunityView;
  readonly filter: OpportunityFilter;
  /** El orden pedido, o `null`: el de la vista. */
  readonly sort: OpportunitySort | null;
  /** Lista entera en vez de las primeras. */
  readonly showAll: boolean;
  /** Incluye lo que está en «Revisar» (`revisar=1`, `listing-quality-1.0.0`). */
  readonly review: boolean;
};

/** El tercil de ubicación como se escribe en la URL (`ubicacion=`). */
export const LOCATION_TIER_CODES: Readonly<Record<LocationTier, string>> = {
  high: "alta",
  mid: "media",
  low: "baja",
};

function tierOf(code: unknown): LocationTier | null {
  return (
    LOCATION_TIERS.find((tier) => LOCATION_TIER_CODES[tier] === code) ?? null
  );
}

export function parseOpportunityQuery(
  params: Readonly<Record<string, string | string[] | undefined>>,
  knownBarrios: ReadonlySet<string>,
  /** El mapa es su propia ruta; las otras dos, la misma. */
  route: "list" | "map" = "list",
): OpportunityQuery {
  const type = z.enum(PROPERTY_TYPES).safeParse(single(params.tipo));
  const business = z.enum(BEST_USE_KINDS).safeParse(single(params.negocio));
  const portal = z
    .enum(REAL_ESTATE_PORTAL_IDS)
    .safeParse(single(params.portal));
  const bedrooms = countSchema.safeParse(single(params.dormitorios));
  const barrios = [...new Set(listOf(params.barrio))]
    .filter((barrio) => knownBarrios.has(barrio))
    .slice(0, MAX_BARRIOS);
  const [minUsd, maxUsd] = rangeOf(
    usdSchema.safeParse(single(params.desde)),
    usdSchema.safeParse(single(params.hasta)),
  );
  const [minAreaM2, maxAreaM2] = rangeOf(
    countSchema.safeParse(single(params.m2desde)),
    countSchema.safeParse(single(params.m2hasta)),
  );
  const reading: OpportunityReadingKind =
    single(params.lectura) === "renta" ? "rent" : "business";
  const focus = z.enum(FOCUS_CODES).safeParse(single(params.foco));
  const sort = sortSchema.safeParse(single(params.orden));
  return {
    view:
      route === "map"
        ? "map"
        : single(params.vista) === "tabla"
          ? "table"
          : "cards",
    filter: {
      ...NO_FILTER,
      propertyType: type.success ? type.data : null,
      reading,
      // Alquilar es uno solo: no hay negocio que elegir.
      business:
        reading === "business" && business.success ? business.data : null,
      barrios,
      portal: portal.success ? portal.data : null,
      ownerDirect: single(params.dueno) === "1",
      minBedrooms: bedrooms.success && bedrooms.data > 0 ? bedrooms.data : null,
      minAreaM2,
      maxAreaM2,
      minUsd,
      maxUsd,
      locationTier: tierOf(single(params.ubicacion)),
      focus: focus.success ? focus.data : null,
    },
    sort: sort.success ? sort.data : null,
    showAll: single(params.ver) === "todos",
    review: single(params.revisar) === "1",
  };
}

/**
 * El orden que se aplica: el pedido o el de la vista, que es lo que deja —el
 * margen o la renta— salvo en las novedades, donde manda lo último.
 */
export function effectiveSort(query: OpportunityQuery): OpportunitySort {
  const { focus, reading } = query.filter;
  return (
    query.sort ?? {
      key:
        focus === "price_cut"
          ? "fecha"
          : focus === "attention" || focus === "passing" || focus === "appeared"
            ? "novedad"
            : leadingSort(reading),
      direction: "desc",
    }
  );
}

/** La cifra que manda en cada lectura. */
export const leadingSort = (
  reading: OpportunityReadingKind,
): OpportunitySortKey => (reading === "rent" ? "renta" : "margen");

export const sortCode = (sort: OpportunitySort): string =>
  `${sort.key}-${sort.direction}`;

/** La ruta de una vista: el mapa tiene la suya. */
export const viewPath = (view: OpportunityView): string =>
  view === "map" ? "/inmuebles/mapa" : "/inmuebles";

/** Lo que filtra, además de la lectura y el foco, que tienen sus controles. */
export type FilterPart =
  | "propertyType"
  | "portal"
  | "business"
  | "barrios"
  | "locationTier"
  | "ownerDirect"
  | "bedrooms"
  | "area"
  | "price";

/** Los parámetros de cada filtro elegido; el resto no aparece. */
function filterParams(
  filter: OpportunityFilter,
): readonly (readonly [part: FilterPart, name: string, value: string])[] {
  const params: (readonly [FilterPart, string, string])[] = [];
  const add = (
    part: FilterPart,
    name: string,
    value: string | number | null,
  ) => {
    if (value !== null) params.push([part, name, String(value)]);
  };
  add("propertyType", "tipo", filter.propertyType);
  add("portal", "portal", filter.portal);
  add("business", "negocio", filter.business);
  for (const barrio of filter.barrios) add("barrios", "barrio", barrio);
  add(
    "locationTier",
    "ubicacion",
    filter.locationTier === null
      ? null
      : LOCATION_TIER_CODES[filter.locationTier],
  );
  add("ownerDirect", "dueno", filter.ownerDirect ? 1 : null);
  add("bedrooms", "dormitorios", filter.minBedrooms);
  add("area", "m2desde", filter.minAreaM2);
  add("area", "m2hasta", filter.maxAreaM2);
  add("price", "desde", filter.minUsd);
  add("price", "hasta", filter.maxUsd);
  return params;
}

/** Lo que se elige con un toque, afuera del formulario. */
const OUTSIDE_FORM: ReadonlySet<FilterPart> = new Set([
  "propertyType",
  "portal",
]);

/**
 * Lo que el formulario de filtros no edita y lleva escondido: la lectura, la
 * vista, el foco, el tipo, el portal, los barrios ya elegidos, lo a revisar y,
 * en la tabla, el orden que eligen sus encabezados.
 */
export function fixedParams(
  query: OpportunityQuery,
): readonly (readonly [string, string])[] {
  const params: (readonly [string, string])[] = [];
  if (query.filter.reading === "rent") params.push(["lectura", "renta"]);
  if (query.view === "table") {
    params.push(["vista", "tabla"]);
    if (query.sort !== null) params.push(["orden", sortCode(query.sort)]);
  }
  for (const [part, name, value] of filterParams(query.filter))
    if (OUTSIDE_FORM.has(part) || part === "barrios")
      params.push([name, value]);
  if (query.filter.focus !== null) params.push(["foco", query.filter.focus]);
  if (query.review) params.push(["revisar", "1"]);
  return params;
}

/** La misma vista sin ningún filtro. */
export function clearedHref(query: OpportunityQuery): string {
  const { reading, focus } = query.filter;
  return opportunityHref(
    { ...query, filter: { ...NO_FILTER, reading, focus } },
    { showAll: false },
  );
}

/** Si hay algo elegido. */
export function hasFilter({ filter }: OpportunityQuery): boolean {
  return filterParams(filter).length > 0;
}

/** Si hay algo elegido en el formulario, que abre desplegado. */
export function hasFormFilter({ filter }: OpportunityQuery): boolean {
  return filterParams(filter).some(([part]) => !OUTSIDE_FORM.has(part));
}

/** La URL de la misma vista con un cambio; `null` borra el parámetro. */
export function opportunityHref(
  query: OpportunityQuery,
  change: Partial<{
    /** Cambiar de lectura suelta el negocio, el foco y el orden de la otra. */
    reading: OpportunityReadingKind;
    view: OpportunityView;
    focus: FocusCode | null;
    sort: OpportunitySort | null;
    showAll: boolean;
    review: boolean;
    /** Lo que cambia de los filtros; el resto queda. */
    filter: Partial<Omit<OpportunityFilter, "reading" | "focus">>;
  }> = {},
): string {
  const filter = { ...query.filter, ...change.filter };
  const reading = change.reading ?? filter.reading;
  const kept = reading === filter.reading;
  const view = change.view ?? query.view;
  const focus =
    change.focus === undefined ? (kept ? filter.focus : null) : change.focus;
  const sort =
    change.sort === undefined ? (kept ? query.sort : null) : change.sort;
  const showAll = change.showAll ?? (kept && query.showAll);
  const review = change.review ?? query.review;
  const search = new URLSearchParams();
  if (reading === "rent") search.set("lectura", "renta");
  if (view === "table") search.set("vista", "tabla");
  for (const [part, name, value] of filterParams(filter))
    if (kept || part !== "business") search.append(name, value);
  if (focus !== null) search.set("foco", focus);
  if (sort !== null) search.set("orden", sortCode(sort));
  if (showAll) search.set("ver", "todos");
  if (review) search.set("revisar", "1");
  const text = search.toString();
  const path = viewPath(view);
  return text === "" ? path : `${path}?${text}`;
}
