import { z } from "zod";

import {
  exactDecimalSchema,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";

import { iolDateSchema, iolTextSchema, parseIolData } from "./iol-response";

/**
 * La ficha de renta fija (`iol-fixed-income-sheet-1.2.0`): quién emite, bajo qué
 * ley y en qué paga, más el cupón y el calendario como IOL los publica. Traen
 * errores medidos: los juzga `bond-schedule`, no este parser.
 */
export const IOL_SHEET_PARSER_VERSION = "iol-fixed-income-sheet-1.2.0";

const text = (max: number) =>
  iolTextSchema(max)
    .nullable()
    .transform((value) => (value === "" ? null : value));

export type IolSheetPayment = {
  /** El orden que le da IOL; un salto es un pago que falta. */
  readonly number: number | null;
  readonly on: string;
  /** Por cada 100 de valor nominal original. */
  readonly amortization: string | null;
  /** En porcentaje. No siempre es anual: ver `bond-schedule`. */
  readonly coupon: string | null;
};

export type IolInstrumentSheet = {
  readonly symbol: string;
  readonly subtype: string | null;
  readonly issuer: string | null;
  readonly sector: string | null;
  readonly law: string | null;
  readonly paymentCurrency: string | null;
  readonly settlementCurrency: string | null;
  readonly bondType: string | null;
  readonly issueDate: string | null;
  readonly maturityDate: string | null;
  readonly rating: string | null;
  readonly couponType: string | null;
  readonly couponFrequency: string | null;
  /** Fracción anual: `0.0875` es 8,75 %. IOL la redondea a un decimal del porcentaje. */
  readonly couponRate: string | null;
  /** Tasa mensual de una letra, en fracción; `null` en lo que no es una letra. */
  readonly billRate: string | null;
  readonly dayCount: string | null;
  readonly payments: readonly IolSheetPayment[];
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
        issue_date: iolDateSchema.nullable(),
        maturity_date: iolDateSchema.nullable(),
        rating: text(80),
        coupon_type: text(32),
        coupon_frequency: text(32),
        // El nombre dice porcentaje y es una fracción.
        coupon_rate_percent: exactDecimalSchema.nullable(),
        bill_rate_percent: exactDecimalSchema.nullable().default(null),
        day_count_convention: text(16),
        payment_schedule: z
          .array(
            z.object({
              payment_number: exactDecimalSchema
                .transform(Number)
                .pipe(z.number().int().positive())
                .nullable(),
              payment_date: iolDateSchema,
              amortization_percent: exactDecimalSchema.nullable(),
              coupon_rate_percent: exactDecimalSchema.nullable(),
            }),
          )
          .max(600)
          .nullable(),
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
        issueDate: row.issue_date,
        maturityDate: row.maturity_date,
        rating: row.rating,
        couponType: row.coupon_type,
        couponFrequency: row.coupon_frequency,
        couponRate: row.coupon_rate_percent,
        billRate: row.bill_rate_percent,
        dayCount: row.day_count_convention,
        payments: (row.payment_schedule ?? []).map((payment) => ({
          number: payment.payment_number,
          on: payment.payment_date,
          amortization: payment.amortization_percent,
          coupon: payment.coupon_rate_percent,
        })),
      })),
  );
  if (parsed.ok && parsed.value.symbol !== symbol) {
    return { ok: false, code: "symbol_mismatch", path: "data.symbol" };
  }
  return parsed;
}
