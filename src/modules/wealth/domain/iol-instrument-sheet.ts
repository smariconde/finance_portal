import { z } from "zod";

import type { AccountParseResult } from "@/modules/account-security/domain/exact-response";

import { iolDateSchema, iolTextSchema, parseIolData } from "./iol-response";

/**
 * De la ficha de renta fija, sólo lo que corta la cartera: emisor, sector, ley y
 * moneda de pago (`iol-fixed-income-sheet-1.0.0`). El cupón y el calendario
 * vienen con errores medidos y entran con el catálogo (`F16-04`).
 */
export const IOL_SHEET_PARSER_VERSION = "iol-fixed-income-sheet-1.0.0";

const text = (max: number) =>
  iolTextSchema(max)
    .nullable()
    .transform((value) => (value === "" ? null : value));

export type IolInstrumentSheet = {
  readonly symbol: string;
  readonly subtype: string | null;
  readonly issuer: string | null;
  readonly sector: string | null;
  readonly law: string | null;
  readonly paymentCurrency: string | null;
  readonly settlementCurrency: string | null;
  readonly bondType: string | null;
  readonly maturityDate: string | null;
};

export function parseIolSheet(
  body: Uint8Array,
  symbol: string,
): AccountParseResult<IolInstrumentSheet> {
  const parsed = parseIolData(
    body,
    z
      .object({
        symbol: z.string(),
        subtype: text(32),
        issuer: text(160),
        sector: text(80),
        law: text(32),
        payment_currency: text(16),
        settlement_currency: text(16),
        bond_type: text(32),
        maturity_date: iolDateSchema.nullable(),
      })
      .transform((row) => ({
        symbol: row.symbol.toUpperCase(),
        subtype: row.subtype,
        issuer: row.issuer,
        sector: row.sector,
        law: row.law,
        paymentCurrency: row.payment_currency,
        settlementCurrency: row.settlement_currency,
        bondType: row.bond_type,
        maturityDate: row.maturity_date,
      })),
  );
  if (parsed.ok && parsed.value.symbol !== symbol) {
    return { ok: false, code: "symbol_mismatch", path: "data.symbol" };
  }
  return parsed;
}
