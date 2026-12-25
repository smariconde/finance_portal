import { z } from "zod";

import {
  exactDecimalSchema,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";

import { iolTextSchema, parseIolData } from "./iol-response";

/**
 * Un panel de IOL (`iol-panel-1.0.0`): último, volumen y puntas de todas sus
 * especies en un pedido. IOL escribe cero donde no hubo operación u oferta; un
 * cero no es un precio y sale nulo.
 */
export const IOL_PANEL_PARSER_VERSION = "iol-panel-1.0.0";

const price = exactDecimalSchema
  .nullable()
  .transform((value) =>
    value === null || value.startsWith("-") || Number(value) === 0
      ? null
      : value,
  );
const side = z
  .object({ price, size: exactDecimalSchema.nullable() })
  .nullable()
  .transform((value) =>
    value === null || value.price === null
      ? null
      : { price: value.price, size: value.size },
  );

const quote = z
  .object({
    instrument: z.object({
      symbol: iolTextSchema(64).pipe(z.string().min(1)),
      name: iolTextSchema(160),
      currency: iolTextSchema(16),
    }),
    quotes: z.object({ last: price, volume: exactDecimalSchema.nullable() }),
    book: z.object({ bid: side, ask: side }).nullable(),
  })
  .transform((row) => ({
    symbol: row.instrument.symbol.toUpperCase(),
    name: row.instrument.name,
    currency: row.instrument.currency.toUpperCase(),
    last: row.quotes.last,
    /** Nominales operados en la rueda. */
    volume: row.quotes.volume,
    bid: row.book?.bid ?? null,
    ask: row.book?.ask ?? null,
  }));

export type IolQuote = z.infer<typeof quote>;

export function parseIolPanel(
  body: Uint8Array,
): AccountParseResult<readonly IolQuote[]> {
  return parseIolData(
    body,
    z
      .array(quote)
      .max(5_000)
      .refine(
        (rows) => new Set(rows.map((row) => row.symbol)).size === rows.length,
      ),
  );
}
