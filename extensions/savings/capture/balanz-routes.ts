import { subtractDays } from "../../../src/modules/temporal/domain/calendar-date";

/**
 * Lo único que la extensión le puede pedir a Balanz (`balanz-routes-1.1.0`, ADR 0094,
 * Decisión 1): `GET`, y sólo estas rutas de consulta. Un test fija la lista; sumar una
 * es una decisión revisable.
 */
export const BALANZ_READ_ROUTES = [
  "estadodecuenta",
  "evoluciondecartera",
  "movimientos",
] as const;

/**
 * Las consultas de la propia página de las que se toma la sesión y el número de cuenta.
 * No se piden: sólo se reconocen cuando la página las hace.
 */
export const BALANZ_SESSION_ROUTES = [
  "estadodecuenta",
  "rendimiento",
  "evoluciondecartera",
  "movimientos",
  "boletos",
] as const;

/** Una consulta a Balanz: qué, y de qué días. */
export type BalanzRead =
  | { readonly kind: "portfolio"; readonly on: string }
  | {
      readonly kind: "evolution" | "movements";
      readonly from: string;
      readonly to: string;
    };

/** Lo más atrás que la página ofrece en Evolución. */
const EVOLUTION_MONTHS = 35;

export function evolutionFrom(today: string): string {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(year, month - 1 - EVOLUTION_MONTHS, 1));
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const day = Math.min(Number(today.slice(8)), lastDay);
  return subtractDays(first.toISOString().slice(0, 10), 1 - day);
}

const PATH = /^\/api\/v1\/([a-z]+)\/(\d{3,12})$/u;

/** La cuenta de una consulta de la página, o `null` si no es una de las declaradas. */
export function sessionAccountOf(url: URL, method: string): string | null {
  if (method.toUpperCase() !== "GET") return null;
  const match = PATH.exec(url.pathname);
  return match !== null &&
    (BALANZ_SESSION_ROUTES as readonly string[]).includes(match[1]!)
    ? match[2]!
    : null;
}

const compact = (day: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) throw new Error("date_invalid");
  return day.replaceAll("-", "");
};

/** La dirección de una consulta, igual a la que arma la página. */
export function balanzPath(account: string, read: BalanzRead): string {
  if (!/^\d{3,12}$/u.test(account)) throw new Error("account_invalid");
  const route = (name: (typeof BALANZ_READ_ROUTES)[number], query: string) =>
    `/api/v1/${name}/${account}?${query}`;
  // La vista en pesos: es la que la página pide al abrir la cartera.
  if (read.kind === "portfolio")
    return route("estadodecuenta", `Fecha=${compact(read.on)}&ta=1&idMoneda=1`);
  const range = `FechaDesde=${compact(read.from)}&FechaHasta=${compact(read.to)}`;
  return read.kind === "evolution"
    ? route("evoluciondecartera", `${range}&idMoneda=2&Tenencia=1&Eventos=1`)
    : route("movimientos", `${range}&ic=0`);
}
