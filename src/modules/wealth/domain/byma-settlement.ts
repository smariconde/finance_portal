import { subtractDays } from "@/modules/temporal/domain/calendar-date";

/**
 * Cuándo liquida una compra en BYMA (`byma-settlement-1.0.0`, `F16-04`): el día
 * hábil siguiente con liquidación. Un día de más mueve varios puntos la TIR de
 * una letra corta.
 *
 * Hasta el 2027-01-01, del calendario de BYMA leído el 2026-12-26. El resto de
 * 2027 son los feriados de la Ley 27.399 con sus traslados: BYMA todavía no
 * publicó ese año, y faltan los días puente y el traslado del 20 de noviembre.
 */
export const BYMA_SETTLEMENT_VERSION = "byma-settlement-1.0.0";

const nextDay = (date: string) => subtractDays(date, -1);

const NO_SESSION: ReadonlySet<string> = new Set([
  "2026-12-25",
  "2026-12-31",
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-24",
  "2027-03-26",
  "2027-04-02",
  "2027-05-25",
  "2027-06-21",
  "2027-07-09",
  "2027-08-16",
  "2027-10-11",
  "2027-12-08",
]);
/** Se negocia y no se liquida. */
const NO_SETTLEMENT: ReadonlySet<string> = new Set([
  "2026-12-24",
  // Jueves Santo: día no laborable, con el mismo criterio de BYMA en 2026.
  "2027-03-25",
]);

const isWeekend = (date: string) =>
  [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
/** Día hábil en la Argentina, desde el 2026-12-25. */
export const hasSession = (date: string) =>
  !isWeekend(date) && !NO_SESSION.has(date);

/** La liquidación a un día hábil (T+1), que es el plazo del panel. */
export function settlesOnFrom(session: string): string {
  let date = nextDay(session);
  while (!hasSession(date) || NO_SETTLEMENT.has(date)) date = nextDay(date);
  return date;
}

/** Buenos Aires es UTC−3 todo el año; antes de las 11 sigue la rueda anterior. */
export function sessionOf(instant: string): string {
  const local = new Date(Date.parse(instant) - 3 * 3_600_000).toISOString();
  let date = local.slice(0, 10);
  if (local.slice(11, 13) < "11") date = subtractDays(date, 1);
  while (!hasSession(date)) date = subtractDays(date, 1);
  return date;
}

/** Las 17:15 de esa rueda en Buenos Aires: desde ahí, un precio es de cierre. */
export const closedAt = (session: string) => `${session}T20:15:00.000Z`;
