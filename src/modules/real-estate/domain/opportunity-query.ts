import { z } from "zod";

import { BEST_USE_KINDS } from "./best-use";
import { PROPERTY_TYPES } from "./listing-capture";
import {
  NO_FILTER,
  OPPORTUNITY_SORT_KEYS,
  type OpportunityFilter,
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
  "since_visit",
  "price_cut",
  "new",
  "stale",
] as const;

export type FocusCode = (typeof FOCUS_CODES)[number];

export const OPPORTUNITY_VIEWS = ["cards", "table", "map"] as const;
export type OpportunityView = (typeof OPPORTUNITY_VIEWS)[number];

const single = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const usdSchema = z
  .string()
  .regex(/^\d{1,10}$/u)
  .transform(Number);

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
  /** Incluye los precios a revisar: menos de la mitad del p25 (`revisar=1`). */
  readonly review: boolean;
};

export function parseOpportunityQuery(
  params: Readonly<Record<string, string | string[] | undefined>>,
  knownBarrios: ReadonlySet<string>,
  /** El mapa es su propia ruta; las otras dos, la misma. */
  route: "list" | "map" = "list",
): OpportunityQuery {
  const type = z.enum(PROPERTY_TYPES).safeParse(single(params.tipo));
  const business = z.enum(BEST_USE_KINDS).safeParse(single(params.negocio));
  const barrio = z.string().max(160).safeParse(single(params.barrio));
  const min = usdSchema.safeParse(single(params.desde));
  const max = usdSchema.safeParse(single(params.hasta));
  const focus = z.enum(FOCUS_CODES).safeParse(single(params.foco));
  const sort = sortSchema.safeParse(single(params.orden));
  const minUsd = min.success ? min.data : null;
  let maxUsd = max.success ? max.data : null;
  // Un rango al revés no filtra todo: se queda con el piso.
  if (minUsd !== null && maxUsd !== null && maxUsd < minUsd) maxUsd = null;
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
      business: business.success ? business.data : null,
      barrio:
        barrio.success && knownBarrios.has(barrio.data) ? barrio.data : null,
      minUsd,
      maxUsd,
      focus: focus.success ? focus.data : null,
    },
    sort: sort.success ? sort.data : null,
    showAll: single(params.ver) === "todos",
    review: single(params.revisar) === "1",
  };
}

/**
 * El orden que se aplica: el pedido o el de la vista, que es el margen salvo
 * en «Bajaron», donde manda lo último que bajó.
 */
export function effectiveSort(query: OpportunityQuery): OpportunitySort {
  return (
    query.sort ?? {
      key: query.filter.focus === "price_cut" ? "fecha" : "margen",
      direction: "desc",
    }
  );
}

export const sortCode = (sort: OpportunitySort): string =>
  `${sort.key}-${sort.direction}`;

/** La ruta de una vista: el mapa tiene la suya. */
export const viewPath = (view: OpportunityView): string =>
  view === "map" ? "/inmuebles/mapa" : "/inmuebles";

/**
 * Lo que el formulario de filtros no edita y lleva escondido: la vista, el
 * foco, lo a revisar y, en la tabla, el orden que eligen sus encabezados.
 */
export function fixedParams(
  query: OpportunityQuery,
): readonly (readonly [string, string])[] {
  const params: (readonly [string, string])[] = [];
  if (query.view === "table") {
    params.push(["vista", "tabla"]);
    if (query.sort !== null) params.push(["orden", sortCode(query.sort)]);
  }
  if (query.filter.focus !== null) params.push(["foco", query.filter.focus]);
  if (query.review) params.push(["revisar", "1"]);
  return params;
}

/** La misma vista sin tipo, negocio, barrio ni precio. */
export function clearedHref(query: OpportunityQuery): string {
  const search = new URLSearchParams(
    fixedParams(query).map(([name, value]) => [name, value]),
  ).toString();
  const path = viewPath(query.view);
  return search === "" ? path : `${path}?${search}`;
}

/** Si hay tipo, negocio, barrio o precio elegidos. */
export function hasFilter({ filter }: OpportunityQuery): boolean {
  return (
    filter.propertyType !== null ||
    filter.business !== null ||
    filter.barrio !== null ||
    filter.minUsd !== null ||
    filter.maxUsd !== null
  );
}

/** La URL de la misma vista con un cambio; `null` borra el parámetro. */
export function opportunityHref(
  query: OpportunityQuery,
  change: Partial<{
    view: OpportunityView;
    focus: FocusCode | null;
    sort: OpportunitySort | null;
    showAll: boolean;
    review: boolean;
  }> = {},
): string {
  const filter = query.filter;
  const view = change.view ?? query.view;
  const focus = change.focus === undefined ? filter.focus : change.focus;
  const sort = change.sort === undefined ? query.sort : change.sort;
  const showAll = change.showAll ?? query.showAll;
  const review = change.review ?? query.review;
  const search = new URLSearchParams();
  if (view === "table") search.set("vista", "tabla");
  if (filter.propertyType !== null) search.set("tipo", filter.propertyType);
  if (filter.business !== null) search.set("negocio", filter.business);
  if (filter.barrio !== null) search.set("barrio", filter.barrio);
  if (filter.minUsd !== null) search.set("desde", String(filter.minUsd));
  if (filter.maxUsd !== null) search.set("hasta", String(filter.maxUsd));
  if (focus !== null) search.set("foco", focus);
  if (sort !== null) search.set("orden", sortCode(sort));
  if (showAll) search.set("ver", "todos");
  if (review) search.set("revisar", "1");
  const text = search.toString();
  const path = viewPath(view);
  return text === "" ? path : `${path}?${text}`;
}
