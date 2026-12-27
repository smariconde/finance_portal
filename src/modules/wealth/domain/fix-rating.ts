import {
  failure,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";
import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import { plainText, readHtml } from "./cnv-statements";

/**
 * La calificación de emisor de largo plazo en la página de FIX SCR
 * (`fix-rating-1.0.0`, `F16-06`), en escala nacional. La página se pide por el
 * número declarado de la empresa y su título tiene que ser el nombre declarado:
 * «MSU S.A.» no es «MSU Energy S.A.».
 */
export const FIX_PARSER_VERSION = "fix-rating-1.0.0";

export const fixIssuerUrl = (id: string) =>
  `https://www.fixscr.com/emisor/view?type=emisor&id=${id}`;

export type IssuerRating = {
  readonly on: string;
  readonly rating: string;
  /** Como la escribe FIX: «Perspectiva Estable», «RW Positivo». */
  readonly outlook: string | null;
};

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/** `23-dic-26` o `16-sept-26`. */
function dateOf(value: string): string | null {
  const parts = /^(\d{2})-([a-z]{3})t?-(?:20)?(\d{2})$/u.exec(value);
  const month = parts === null ? -1 : MONTHS.indexOf(parts[2]!);
  if (parts === null || month < 0) return null;
  const date = `20${parts[3]}-${String(month + 1).padStart(2, "0")}-${parts[1]}`;
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === date
    ? date
    : null;
}

/** `null` si la página existe y no trae una calificación de largo plazo. */
export function parseFixRating(
  body: Uint8Array,
  name: string,
): AccountParseResult<IssuerRating | null> {
  const source = readHtml(body);
  if (source === null) return failure("not_text");
  const html = source.replace(/<!--[\s\S]*?-->/gu, "");
  const title = /<h1[^>]*class="name-entidad"[^>]*>([^<]*)<\/h1>/u.exec(html);
  if (title === null) return failure("schema_changed", "title");
  if (plainText(title[1]!) !== name) return failure("other_issuer");

  const from = html.indexOf("Calificación Nacional</h2>");
  if (from < 0) return { ok: true, value: null };
  const until = html.indexOf("<h2", from);
  const section = html.slice(from, until < 0 ? undefined : until);
  const found: IssuerRating[] = [];
  for (const row of section.split(/<div class="Rtable-row">/u).slice(1)) {
    const cells = new Map<string, string>();
    for (const cell of row.split(/<div class="Rtable-cell">/u).slice(1)) {
      const [, heading, content] =
        /^\s*<div class="Rtable-cell--heading">([^<]*)<\/div>([\s\S]*)$/u.exec(
          cell,
        ) ?? [];
      if (heading !== undefined) {
        cells.set(plainText(heading), plainText(content!));
      }
    }
    if (cells.get("Plazo") !== "Largo Plazo") continue;
    const on = dateOf(cells.get("Fecha") ?? "");
    const rating = cells.get("Rating") ?? "";
    if (on === null) return failure("schema_changed", "date");
    if (!/^(?:[A-D]{1,3}[+-]?)\(arg\)$/u.test(rating)) {
      return failure("schema_changed", "rating");
    }
    const outlook = cells.get("Perspectiva") ?? "";
    found.push({
      on,
      rating,
      outlook: outlook === "" ? null : outlook.slice(0, 40),
    });
  }
  if (found.length > 1) return failure("schema_changed", "repeated");
  return { ok: true, value: found[0] ?? null };
}

/** FIX revisa cada empresa al menos una vez por año. */
export const RATING_DAYS = 365;
export const ratingExpired = (rating: IssuerRating, today: string) =>
  calendarDaysBetween(rating.on, today) > RATING_DAYS;
