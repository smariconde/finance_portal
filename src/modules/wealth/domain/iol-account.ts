import { z } from "zod";

import { exactDecimalSchema } from "@/modules/account-security/domain/exact-response";

/** Saldos, posiciones e historia de una cuenta argentina de IOL (ADR 0093). */
const terms = z.object({
  t0: exactDecimalSchema,
  t1: exactDecimalSchema,
  t2: exactDecimalSchema,
  t3: exactDecimalSchema,
});
export const balanceSchema = z.object({
  totals: terms,
  available: terms,
  committed: terms,
});
export type IolTerms = z.infer<typeof terms>;
export type IolBalance = z.infer<typeof balanceSchema>;
export type IolBalances = {
  readonly ars: IolBalance;
  readonly usd: IolBalance;
};

/** Una tenencia como la informa IOL, valuada en pesos. */
export type IolPosition = {
  readonly symbol: string;
  readonly name: string;
  readonly type: string;
  readonly assetClass: string;
  readonly currency: string;
  readonly lotSize: string;
  readonly quantity: string;
  readonly price: string;
  readonly totalCost: string;
  readonly unrealizedPl: string;
  readonly parentSymbol: string | null;
  readonly maturityDate: string | null;
};

type Flow = { readonly ars: string; readonly usd: string };

/**
 * El patrimonio de ayer y el resultado de hoy en pesos. Sólo lo traía la API: las
 * fotos leídas por el MCP lo tienen nulo.
 */
export type IolPerformance = {
  readonly baseValue: string;
  readonly profitLoss: string;
  readonly deposits: Flow;
  readonly withdrawals: Flow;
} | null;

export type IolAccountDay = {
  readonly date: string;
  readonly equityArs: string;
  readonly equityMep: string;
  readonly equityCcl: string;
  readonly mep: string;
  readonly ccl: string;
  readonly depositsArs: string;
  readonly depositsUsd: string;
  readonly withdrawalsArs: string;
  readonly withdrawalsUsd: string;
  readonly pledged: boolean;
};
