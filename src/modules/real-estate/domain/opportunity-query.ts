import { z } from "zod";

import { PROPERTY_TYPES } from "./listing-capture";
import { NO_FILTER, type OpportunityFilter } from "./opportunity-ranking";

/**
 * Los filtros de `/inmuebles` leídos de la URL (`F13-11`). Esquema cerrado y
 * tolerante: un parámetro que no valida se ignora —nunca rompe la página ni
 * filtra por algo que el owner no pidió—, y un barrio que no está entre los
 * leídos tampoco filtra.
 */
export const FOCUS_CODES = [
  "best_use_passes",
  "best_use_almost",
  "best_use_no",
  "best_use_none",
  "below_p25",
  "since_visit",
  "price_cut",
  "stale",
  "new_below_p25",
  "relist",
] as const;

export type FocusCode = (typeof FOCUS_CODES)[number];

const single = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const usdSchema = z
  .string()
  .regex(/^\d{1,10}$/u)
  .transform(Number);

export type OpportunityQuery = {
  readonly filter: OpportunityFilter;
  /** Lista entera en vez de las primeras. */
  readonly showAll: boolean;
  /** Incluye los precios a revisar: menos de la mitad del p25 (`revisar=1`). */
  readonly review: boolean;
};

export function parseOpportunityQuery(
  params: Readonly<Record<string, string | string[] | undefined>>,
  knownBarrios: ReadonlySet<string>,
): OpportunityQuery {
  const type = z.enum(PROPERTY_TYPES).safeParse(single(params.tipo));
  const barrio = z.string().max(160).safeParse(single(params.barrio));
  const min = usdSchema.safeParse(single(params.desde));
  const max = usdSchema.safeParse(single(params.hasta));
  const focus = z.enum(FOCUS_CODES).safeParse(single(params.foco));
  const minUsd = min.success ? min.data : null;
  let maxUsd = max.success ? max.data : null;
  // Un rango al revés no filtra todo: se queda con el piso.
  if (minUsd !== null && maxUsd !== null && maxUsd < minUsd) maxUsd = null;
  return {
    filter: {
      ...NO_FILTER,
      propertyType: type.success ? type.data : null,
      barrio:
        barrio.success && knownBarrios.has(barrio.data) ? barrio.data : null,
      minUsd,
      maxUsd,
      focus: focus.success ? focus.data : null,
    },
    showAll: single(params.ver) === "todos",
    review: single(params.revisar) === "1",
  };
}

/** Las vistas que leen los mismos filtros: la lista, el mapa y los casos (`F13-10`). */
export type OpportunityPath =
  "/inmuebles" | "/inmuebles/mapa" | "/inmuebles/casos";

/** La URL de la misma vista con un cambio; `null` borra el parámetro. */
export function opportunityHref(
  query: OpportunityQuery,
  change: Partial<{
    focus: FocusCode | null;
    showAll: boolean;
    review: boolean;
  }>,
  path: OpportunityPath = "/inmuebles",
): string {
  const filter = query.filter;
  const focus = change.focus === undefined ? filter.focus : change.focus;
  const showAll = change.showAll ?? query.showAll;
  const review = change.review ?? query.review;
  const search = new URLSearchParams();
  if (filter.propertyType !== null) search.set("tipo", filter.propertyType);
  if (filter.barrio !== null) search.set("barrio", filter.barrio);
  if (filter.minUsd !== null) search.set("desde", String(filter.minUsd));
  if (filter.maxUsd !== null) search.set("hasta", String(filter.maxUsd));
  if (focus !== null) search.set("foco", focus);
  if (showAll) search.set("ver", "todos");
  if (review) search.set("revisar", "1");
  const text = search.toString();
  return text === "" ? path : `${path}?${text}`;
}
