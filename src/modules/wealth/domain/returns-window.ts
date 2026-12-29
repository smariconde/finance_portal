import {
  subtractCalendarMonths,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";

/**
 * Qué parte de la historia se mide (`returns-window-1.0.0`, `F17-05`). Un período
 * cuenta desde un cierre: «un mes» es desde el cierre de hace un mes, y del 1 al 31 de
 * enero parte del 31 de diciembre. El último día es el último de la historia, no hoy.
 */
export const RETURN_PRESETS = ["1m", "3m", "6m", "anio", "1a", "todo"] as const;
export type ReturnPreset = (typeof RETURN_PRESETS)[number];
export type ReturnsPeriod =
  | { readonly kind: "preset"; readonly preset: ReturnPreset }
  /** Los dos días adentro. */
  | { readonly kind: "dates"; readonly from: string; readonly to: string };
export type HistorySpan = { readonly first: string; readonly last: string };
export type ReturnsWindow = { readonly base: string; readonly to: string };

export const WHOLE: ReturnsPeriod = { kind: "preset", preset: "todo" };
const MONTHS: Readonly<Partial<Record<ReturnPreset, number>>> = {
  "1m": 1,
  "3m": 3,
  "6m": 6,
  "1a": 12,
};

function presetBase(preset: ReturnPreset, last: string): string | null {
  if (preset === "anio")
    return `${String(Number(last.slice(0, 4)) - 1).padStart(4, "0")}-12-31`;
  const months = MONTHS[preset];
  return months === undefined ? null : subtractCalendarMonths(last, months);
}

/** Un período más largo que la historia no se ofrece: diría lo mismo que «Todo». */
export function presetFits(
  preset: ReturnPreset,
  { first, last }: HistorySpan,
): boolean {
  const base = presetBase(preset, last);
  return base === null || (base >= first && base < last);
}

const isDay = (text: string | null): text is string =>
  text !== null &&
  /^\d{4}-\d{2}-\d{2}$/u.test(text) &&
  !Number.isNaN(Date.parse(text)) &&
  new Date(text).toISOString().slice(0, 10) === text;

/** Dos fechas que sirven: existen, van en orden y tocan la historia. */
export const datesFit = (
  from: string,
  to: string,
  { first, last }: HistorySpan,
): boolean =>
  isDay(from) && isDay(to) && from <= to && from <= last && to >= first;

/** Lo que dice la dirección de la página; lo que no se entiende es «Todo». */
export function readPeriod(
  query: { readonly get: (name: string) => string | null },
  span: HistorySpan,
): ReturnsPeriod {
  const [from, to] = [query.get("desde"), query.get("hasta")];
  if (from !== null && to !== null && datesFit(from, to, span))
    return { kind: "dates", from, to };
  const preset = RETURN_PRESETS.find((key) => key === query.get("periodo"));
  return preset !== undefined && presetFits(preset, span)
    ? { kind: "preset", preset }
    : WHOLE;
}

const KEYS = ["periodo", "desde", "hasta"] as const;
/** La misma dirección con otro período; lo demás queda. */
export function withPeriod(query: string, period: ReturnsPeriod): string {
  const next = new URLSearchParams(query);
  for (const key of KEYS) next.delete(key);
  if (period.kind === "dates") {
    next.set("desde", period.from);
    next.set("hasta", period.to);
  } else if (period.preset !== "todo") next.set("periodo", period.preset);
  return next.toString();
}
/** Lleva el período elegido a otra vista de la misma página. */
export function carryPeriod(
  href: string,
  query: { readonly get: (name: string) => string | null },
): string {
  const [path, own = ""] = href.split("?");
  const next = new URLSearchParams(own);
  for (const key of KEYS) {
    const value = query.get(key);
    if (value !== null) next.set(key, value);
  }
  const text = next.toString();
  return text === "" ? path! : `${path}?${text}`;
}

/** Entre qué cierres se mide; `null` es toda la historia. */
export function windowOf(
  period: ReturnsPeriod,
  { first, last }: HistorySpan,
): ReturnsWindow | null {
  if (period.kind === "dates") {
    const base = subtractDays(period.from, 1);
    const to = period.to < last ? period.to : last;
    return base < first && to === last ? null : { base, to };
  }
  const base = presetBase(period.preset, last);
  return base === null || base < first ? null : { base, to: last };
}

/** Los años de la historia, el último primero, con sus fechas. */
export function calendarYears({ first, last }: HistorySpan): readonly {
  readonly year: string;
  readonly from: string;
  readonly to: string;
}[] {
  const years = [];
  for (
    let year = Number(last.slice(0, 4));
    year >= Number(first.slice(0, 4));
    year -= 1
  )
    years.push({
      year: String(year),
      from: `${year}-01-01`,
      to: `${year}-12-31`,
    });
  return years;
}
