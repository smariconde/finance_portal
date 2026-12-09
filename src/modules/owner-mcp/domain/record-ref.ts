import { z } from "zod";

/**
 * Las referencias que comparten los datasets (ADR 0091, sección 2):
 * `company:AAPL`, `property:remax-ar.<id>`. Son lo que el asistente pasa de
 * `search` o `query_data` a `get_record`; nunca un ID interno de la base.
 */
export const RECORD_KINDS = ["company", "property"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

const TICKER = /^[A-Z][A-Z0-9.-]{0,15}$/u;
const LISTING = /^[a-z0-9-]{2,30}\.[A-Za-z0-9_-]{1,80}$/u;

export const recordRefSchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .describe(
    "Una referencia de search o query_data: company:AAPL, property:remax-ar.<id>.",
  );

export type RecordRef =
  | { readonly kind: "company"; readonly ticker: string }
  | { readonly kind: "property"; readonly key: string };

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
  return null;
}
