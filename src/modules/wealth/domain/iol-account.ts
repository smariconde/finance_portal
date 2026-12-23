import { z } from "zod";

import {
  exactDecimalSchema,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";

import { iolDateSchema, iolTextSchema, parseIolData } from "./iol-response";

/**
 * Saldos, posiciones, patrimonio del día e historia de una cuenta argentina de
 * IOL (`iol-account-1.0.0`, ADR 0093). Las formas salen de la OpenAPI y de una
 * cuenta medida en `F16-01`.
 */
export const IOL_ACCOUNT_PARSER_VERSION = "iol-account-1.0.0";

const terms = z.object({
  t0: exactDecimalSchema,
  t1: exactDecimalSchema,
  t2: exactDecimalSchema,
  t3: exactDecimalSchema,
});
const balance = z.object({
  totals: terms,
  available: terms,
  committed: terms,
});
export type IolTerms = z.infer<typeof terms>;
export type IolBalance = z.infer<typeof balance>;
export type IolBalances = {
  readonly ars: IolBalance;
  readonly usd: IolBalance;
};

export function parseIolBalances(
  body: Uint8Array,
): AccountParseResult<IolBalances> {
  return parseIolData(body, z.object({ ars: balance, usd: balance }));
}

const instrument = z.object({
  symbol: iolTextSchema(64).pipe(z.string().min(1)),
  name: iolTextSchema(160),
  type: iolTextSchema(64),
  asset_class: iolTextSchema(64),
  currency: iolTextSchema(16),
  lot_size: exactDecimalSchema,
});

const position = z
  .object({
    instrument,
    quantity: exactDecimalSchema,
    cost_basis: z.object({ total_cost: exactDecimalSchema }),
    market_value: z.object({ current_price: exactDecimalSchema }),
    profit_loss: z.object({ unrealized_pl: exactDecimalSchema }),
    parent_instrument: z
      .object({ symbol: iolTextSchema(64).pipe(z.string().min(1)) })
      .nullable()
      .optional(),
    maturity_date: iolDateSchema.nullable().optional(),
  })
  .transform((row) => ({
    symbol: row.instrument.symbol.toUpperCase(),
    name: row.instrument.name,
    type: row.instrument.type,
    assetClass: row.instrument.asset_class,
    currency: row.instrument.currency.toUpperCase(),
    lotSize: row.instrument.lot_size,
    quantity: row.quantity,
    price: row.market_value.current_price,
    totalCost: row.cost_basis.total_cost,
    unrealizedPl: row.profit_loss.unrealized_pl,
    parentSymbol: row.parent_instrument?.symbol.toUpperCase() ?? null,
    maturityDate: row.maturity_date ?? null,
  }));

/** Una tenencia como la informa IOL, valuada en pesos. */
export type IolPosition = z.infer<typeof position>;
export type IolPositions = {
  readonly totalMarketValue: string;
  readonly positions: readonly IolPosition[];
};

/** Exige que la valuación venga en pesos: es la que se pidió. */
export function parseIolPositions(
  body: Uint8Array,
): AccountParseResult<IolPositions> {
  return parseIolData(
    body,
    z
      .object({
        total_market_value: exactDecimalSchema,
        currency: z.string().regex(/^ars$/iu),
        positions: z.array(position).max(2_000),
        positions_count: exactDecimalSchema,
      })
      .refine(
        (value) => value.positions_count === String(value.positions.length),
        {
          path: ["positions_count"],
        },
      )
      .transform((value) => ({
        totalMarketValue: value.total_market_value,
        positions: value.positions,
      })),
  );
}

const flow = z.object({ ars: exactDecimalSchema, usd: exactDecimalSchema });
const cashFlow = z.object({ deposits: flow, withdrawals: flow });

export type IolPerformance = {
  readonly baseValue: string;
  readonly profitLoss: string;
  readonly deposits: { readonly ars: string; readonly usd: string };
  readonly withdrawals: { readonly ars: string; readonly usd: string };
} | null;

/** El patrimonio de ayer y el resultado de hoy en pesos; `null` si IOL no cerró ayer. */
export function parseIolPerformance(
  body: Uint8Array,
): AccountParseResult<IolPerformance> {
  return parseIolData(
    body,
    z
      .object({
        status: z.enum(["complete", "pending"]),
        currency: z.string().regex(/^ars$/iu),
        base_value: exactDecimalSchema.nullable(),
        profit_loss: exactDecimalSchema.nullable(),
        cash_flow: cashFlow,
      })
      .transform((value) =>
        value.status === "pending" ||
        value.base_value === null ||
        value.profit_loss === null
          ? null
          : {
              baseValue: value.base_value,
              profitLoss: value.profit_loss,
              deposits: value.cash_flow.deposits,
              withdrawals: value.cash_flow.withdrawals,
            },
      ),
  );
}

const day = z
  .object({
    date: iolDateSchema,
    equity: z.object({
      ars: exactDecimalSchema,
      usd_mep: exactDecimalSchema,
      usd_ccl: exactDecimalSchema,
    }),
    exchange_rate: z.object({
      mep: exactDecimalSchema,
      ccl: exactDecimalSchema,
    }),
    cash_flow: cashFlow,
    has_pledged_collateral: z.boolean(),
  })
  .transform((value) => ({
    date: value.date,
    equityArs: value.equity.ars,
    equityMep: value.equity.usd_mep,
    equityCcl: value.equity.usd_ccl,
    mep: value.exchange_rate.mep,
    ccl: value.exchange_rate.ccl,
    depositsArs: value.cash_flow.deposits.ars,
    depositsUsd: value.cash_flow.deposits.usd,
    withdrawalsArs: value.cash_flow.withdrawals.ars,
    withdrawalsUsd: value.cash_flow.withdrawals.usd,
    pledged: value.has_pledged_collateral,
  }));

export type IolAccountDay = z.infer<typeof day>;

/** Un día repetido se rechaza: dos patrimonios del mismo día no se eligen. */
export function parseIolHistory(body: Uint8Array): AccountParseResult<{
  readonly status: "complete" | "partial";
  readonly days: readonly IolAccountDay[];
}> {
  return parseIolData(
    body,
    z
      .object({
        status: z.enum(["complete", "partial"]),
        history: z.array(day).max(800),
      })
      .refine(
        (value) =>
          new Set(value.history.map(({ date }) => date)).size ===
          value.history.length,
        { path: ["history"] },
      )
      .transform((value) => ({ status: value.status, days: value.history })),
  );
}
