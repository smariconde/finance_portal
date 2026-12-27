import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import { hasSession } from "./byma-settlement";

/**
 * Qué pedir al abrir (`wealth-freshness-1.3.0`). Se decide por el último intento
 * de cada parte, no por el dato: un día sin movimientos también está al día. La
 * cuenta y el panel de renta fija se vuelven a pedir a los 5 minutos en la rueda y a la hora fuera de ella;
 * los movimientos, a la hora; la historia, una vez por día; la ficha de una
 * emisión, una vez por semana. Los
 * fondos de CAFCI, una vez por día; la tasa de caución, cada media hora y sólo con la
 * rueda abierta, porque afuera no hay tasa. Un emisor, una vez por semana, o al otro
 * día si algo suyo no se pudo leer. Una falla no se repite sola durante 5 minutos.
 */
export const WEALTH_FRESHNESS_VERSION = "wealth-freshness-1.3.0";

const MINUTE = 60_000;
const OPEN_MS = 5 * MINUTE;
const CLOSED_MS = 60 * MINUTE;
const REPO_MS = 30 * MINUTE;
const RETRY_MS = 5 * MINUTE;
export const SHEET_DAYS = 7;

export const WEALTH_PARTS = [
  "account",
  "panel",
  "history",
  "movements",
  "sheets",
  "funds",
  "repos",
  "issuers",
] as const;
export type WealthPart = (typeof WEALTH_PARTS)[number];

export type PartAttempt = {
  readonly status: "succeeded" | "failed" | "quarantined";
  readonly finishedAt: string;
};

/** Buenos Aires no cambia la hora: es UTC−3 todo el año. */
const local = (instant: string) =>
  new Date(Date.parse(instant) - 3 * 60 * MINUTE);
export const buenosAiresDay = (instant: string) =>
  local(instant).toISOString().slice(0, 10);

/** Lunes a viernes de 11 a 17, sin feriados: de más pide, nunca de menos. */
export function inLocalSession(now: string): boolean {
  const at = local(now);
  const hour = at.getUTCHours();
  return at.getUTCDay() >= 1 && at.getUTCDay() <= 5 && hour >= 11 && hour < 17;
}

export function partDue(
  part: Exclude<WealthPart, "sheets" | "issuers">,
  last: PartAttempt | null,
  now: string,
): boolean {
  if (
    part === "repos" &&
    !(inLocalSession(now) && hasSession(buenosAiresDay(now)))
  ) {
    return false;
  }
  if (last === null) return true;
  const age = Date.parse(now) - Date.parse(last.finishedAt);
  if (last.status !== "succeeded") return age >= RETRY_MS;
  switch (part) {
    case "account":
    case "panel":
      return age >= (inLocalSession(now) ? OPEN_MS : CLOSED_MS);
    case "movements":
      return age >= CLOSED_MS;
    case "repos":
      return age >= REPO_MS;
    case "funds":
    case "history":
      return buenosAiresDay(last.finishedAt) !== buenosAiresDay(now);
  }
}

export function issuerDue(
  last: { readonly checkedAt: string; readonly code: string | null } | null,
  now: string,
): boolean {
  if (last === null) return true;
  const days = calendarDaysBetween(
    buenosAiresDay(last.checkedAt),
    buenosAiresDay(now),
  );
  return days >= (last.code === null ? SHEET_DAYS : 1);
}

export function sheetDue(checkedAt: string | null, now: string): boolean {
  return (
    checkedAt === null ||
    calendarDaysBetween(buenosAiresDay(checkedAt), buenosAiresDay(now)) >=
      SHEET_DAYS
  );
}
