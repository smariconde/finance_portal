import { z } from "zod";

import {
  exactDecimalSchema,
  exactIntegerSchema,
  failure,
  issuePath,
  readExactJson,
  type AccountParseResult,
} from "../../account-security/domain/exact-response";

import {
  savingsPortfolioReadingSchema,
  type SavingsCash,
  type SavingsCurrency,
  type SavingsPortfolioReading,
} from "./savings-reading";

/**
 * Lee la cartera que publica Balanz (`balanz-estadodecuenta-1.0.0`, ADR 0094), en la
 * vista en pesos. Corre en la extensión: lo que no está acá no sale del navegador. La
 * API no está documentada; si algo de lo que se usa cambia, se rechaza la lectura
 * entera y se nombra dónde, nunca el valor. Un campo nuevo que no se usa se ignora.
 */
export const BALANZ_PORTFOLIO_VERSION = "balanz-estadodecuenta-1.0.0";

const PESOS = 1;
const CURRENCY_BY_ID: Readonly<Record<number, SavingsCurrency>> = {
  1: "ARS",
  2: "USD",
  4: "USD_CABLE",
};

const name = z.string().trim();
const responseSchema = z.object({
  tenencia: z.array(
    z.object({
      Tipo: name.min(1),
      Ticker: name.min(1),
      /** En qué moneda viene la vista, no la del instrumento. */
      idMoneda: exactIntegerSchema,
      Moneda: name.min(1),
      Descripcion: name.nullable(),
      Cantidad: exactDecimalSchema,
      Precio: exactDecimalSchema,
      ValorInicial: exactDecimalSchema,
      ValorActualPesos: exactDecimalSchema,
      NoRealizado: exactDecimalSchema,
    }),
  ),
  liquidez: z.array(
    z.object({
      idMoneda: exactIntegerSchema,
      DInm: exactDecimalSchema,
      Cotizacion: exactDecimalSchema,
    }),
  ),
  tenenciaActual: z
    .array(
      z.object({
        TotalPesos: exactDecimalSchema,
        TotalAnterior: exactDecimalSchema,
        Movimientos: exactDecimalSchema,
        CotizacionMEP: exactDecimalSchema,
      }),
    )
    .length(1),
});

export function parseBalanzPortfolio(
  body: string,
  taken: { readonly capturedAt: string; readonly on: string },
): AccountParseResult<SavingsPortfolioReading> {
  const json = readExactJson(new TextEncoder().encode(body));
  if (json === null) return failure("not_json");
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success)
    return failure("schema_mismatch", issuePath(parsed.error));
  const { tenencia, liquidez, tenenciaActual } = parsed.data;
  if (tenencia.some((row) => row.idMoneda !== PESOS))
    return failure("not_in_pesos", "tenencia.idMoneda");

  const cash: SavingsCash[] = [];
  for (const row of liquidez) {
    const currency = CURRENCY_BY_ID[row.idMoneda];
    if (currency !== undefined)
      cash.push({ currency, amount: row.DInm, rateArs: row.Cotizacion });
    else if (/[1-9]/u.test(row.DInm))
      return failure("unknown_currency", "liquidez.idMoneda");
  }
  if (!cash.some(({ currency }) => currency === "ARS"))
    return failure("cash_missing", "liquidez");

  const [current] = tenenciaActual;
  const reading = savingsPortfolioReadingSchema.safeParse({
    ...taken,
    totalArs: current!.TotalPesos,
    previousTotalArs: current!.TotalAnterior,
    movementsArs: current!.Movimientos,
    mep: current!.CotizacionMEP,
    positions: tenencia.map((row) => ({
      type: row.Tipo.slice(0, 200),
      ticker: row.Ticker,
      name: (row.Descripcion || row.Ticker).slice(0, 200),
      currency: row.Moneda.slice(0, 200),
      quantity: row.Cantidad,
      price: row.Precio,
      valueArs: row.ValorActualPesos,
      costArs: row.ValorInicial,
      unrealizedArs: row.NoRealizado,
    })),
    cash,
  });
  return reading.success
    ? { ok: true, value: reading.data }
    : failure("reading_invalid", issuePath(reading.error));
}
