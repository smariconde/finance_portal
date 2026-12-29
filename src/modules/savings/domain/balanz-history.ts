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
  savingsHistoryReadingSchema,
  type MovementCurrency,
  type SavingsEvolutionReading,
  type SavingsHistoryReading,
  type SavingsMovementsReading,
} from "./savings-history";

/**
 * Lee la evolución y los movimientos que publica Balanz (`balanz-evolucion-1.0.0` y
 * `balanz-movimientos-1.0.0`, ADR 0094). Corre en la extensión, con las mismas reglas
 * que la cartera: si algo de lo que se usa cambia, se rechaza la respuesta entera y se
 * nombra el campo, nunca su valor.
 */
export const BALANZ_EVOLUTION_VERSION = "balanz-evolucion-1.0.0";
export const BALANZ_MOVEMENTS_VERSION = "balanz-movimientos-1.0.0";

const parseBody = (body: string) =>
  readExactJson(new TextEncoder().encode(body));

/** `29/12/2026` → `2026-12-29`. */
const localDate = z
  .string()
  .regex(/^\d{2}\/\d{2}\/\d{4}$/u)
  .transform((text) => text.split("/").reverse().join("-"));

const evolutionResponse = z.object({
  tenencia: z
    .array(z.object({ Fecha: localDate, Tenencia: exactDecimalSchema }))
    .min(1),
  rendimiento: z.array(
    z.object({ Fecha: localDate, RendimientoAbs: exactDecimalSchema }),
  ),
});

function closed<T extends SavingsHistoryReading>(
  value: unknown,
): AccountParseResult<T> {
  const reading = savingsHistoryReadingSchema.safeParse(value);
  return reading.success
    ? { ok: true, value: reading.data as T }
    : failure("reading_invalid", issuePath(reading.error));
}

export function parseBalanzEvolution(
  body: string,
  capturedAt: string,
): AccountParseResult<SavingsEvolutionReading> {
  const json = parseBody(body);
  if (json === null) return failure("not_json");
  const parsed = evolutionResponse.safeParse(json);
  if (!parsed.success)
    return failure("schema_mismatch", issuePath(parsed.error));
  const { tenencia, rendimiento } = parsed.data;
  const gains = new Map(
    rendimiento.map((row) => [row.Fecha, row.RendimientoAbs]),
  );
  if (gains.size !== rendimiento.length)
    return failure("repeated_day", "rendimiento.Fecha");
  return closed({
    part: "evolution",
    capturedAt,
    days: tenencia.map(({ Fecha, Tenencia }) => ({
      on: Fecha,
      valueUsd: Tenencia,
      gainUsd: gains.get(Fecha) ?? null,
    })),
  });
}

const CURRENCY_BY_ID: Readonly<Record<number, MovementCurrency>> = {
  1: "ARS",
  2: "USD",
  4: "USD_CABLE",
  24: "USD_7000",
};

/** La fecha viene sola o con hora; se usa el día. */
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+)?$/u)
  .transform((text) => text.slice(0, 10));
const text = z.string().trim();
const movementsResponse = z.object({
  movimiento: z.array(
    z.object({
      Concertacion: isoDay,
      Liquidacion: isoDay,
      descripcion: text.min(1),
      ticker: text.nullable(),
      TipoInstrumento: text.nullable(),
      cantidad: exactDecimalSchema,
      precio: exactDecimalSchema,
      idMoneda: exactIntegerSchema,
      importe: exactDecimalSchema,
    }),
  ),
});

export function parseBalanzMovements(
  body: string,
  asked: {
    readonly capturedAt: string;
    readonly from: string;
    readonly to: string;
  },
): AccountParseResult<SavingsMovementsReading> {
  const json = parseBody(body);
  if (json === null) return failure("not_json");
  const parsed = movementsResponse.safeParse(json);
  if (!parsed.success)
    return failure("schema_mismatch", issuePath(parsed.error));
  const rows = parsed.data.movimiento;
  if (rows.some(({ idMoneda }) => CURRENCY_BY_ID[idMoneda] === undefined))
    return failure("unknown_currency", "movimiento.idMoneda");
  return closed({
    part: "movements",
    ...asked,
    rows: rows.map((row) => ({
      tradedOn: row.Concertacion,
      settledOn: row.Liquidacion,
      text: row.descripcion.slice(0, 200),
      ticker: row.ticker || null,
      instrumentType: row.TipoInstrumento || null,
      quantity: row.cantidad,
      price: row.precio,
      currency: CURRENCY_BY_ID[row.idMoneda],
      amount: row.importe,
    })),
  });
}
