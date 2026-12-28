import { z } from "zod";

/**
 * Las referencias que comparten los datasets (ADR 0091, sección 2):
 * `company:AAPL`, `property:remax-ar.<id>`. Son lo que el asistente pasa de
 * `search` o `query_data` a `get_record`; nunca un ID interno de la base.
 */
export const RECORD_KINDS = [
  "company",
  "property",
  "trade",
  "stats",
  "note",
  "wealth",
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

const TICKER = /^[A-Z][A-Z0-9.-]{0,15}$/u;
const LISTING = /^[a-z0-9-]{2,30}\.[A-Za-z0-9_-]{1,80}$/u;
/** El segmento de `/diario/[trade]` (`tradeRefSchema`). */
const TRADE = /^[0-9]{1,32}-[0-9]{1,32}(?:-b)?$/u;
export const STATS_TOPICS = ["trading"] as const;
/** El plan de los titulares y la plata sin invertir (`F16-10`). */
export const WEALTH_TOPICS = ["plan", "cash"] as const;

export const recordRefSchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .describe(
    "Una referencia de search o query_data: company:AAPL, property:remax-ar.<id>, trade:<ref>, stats:trading, note:<número>, wealth:plan, wealth:cash.",
  );

export type RecordRef =
  | { readonly kind: "company"; readonly ticker: string }
  | { readonly kind: "property"; readonly key: string }
  | { readonly kind: "trade"; readonly ref: string }
  | { readonly kind: "stats"; readonly topic: (typeof STATS_TOPICS)[number] }
  | { readonly kind: "note"; readonly number: number }
  | {
      readonly kind: "wealth";
      readonly topic: (typeof WEALTH_TOPICS)[number];
    };

export function companyRef(ticker: string): string {
  return `company:${ticker}`;
}

export function propertyRef(key: string): string {
  return `property:${key}`;
}

/** Una referencia válida, o `null` si no es de un tipo que el MCP sepa abrir. */
export function parseRecordRef(value: string): RecordRef | null {
  const separator = value.indexOf(":");
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  const body = value.slice(separator + 1);
  if (kind === "company") {
    const ticker = body.toUpperCase();
    return TICKER.test(ticker) ? { kind, ticker } : null;
  }
  if (kind === "property")
    return LISTING.test(body) ? { kind, key: body } : null;
  if (kind === "trade") return TRADE.test(body) ? { kind, ref: body } : null;
  if (kind === "stats" && body === "trading") return { kind, topic: body };
  if (kind === "note" && /^[1-9][0-9]{0,8}$/u.test(body))
    return { kind, number: Number(body) };
  if (kind === "wealth") {
    const topic = WEALTH_TOPICS.find((item) => item === body);
    return topic === undefined ? null : { kind, topic };
  }
  return null;
}
