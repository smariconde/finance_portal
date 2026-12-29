import { z } from "zod";

import { savingsAccountSchema, savingsDecimalSchema } from "./savings-reading";

/**
 * La historia de Balanz que manda la extensión (`savings-history-1.0.0`, `F17-03`,
 * [ADR 0094](../../../../docs/architecture/adr/0094-personal-savings-balanz-extension.md)),
 * por la misma dirección que la cartera y de a una parte: el valor de cada día, o los
 * movimientos de una ventana. Es cerrado, y lo comparten la extensión y el servidor:
 * no importa nada con el alias `@`.
 */
export const SAVINGS_HISTORY_VERSION = "savings-history-1.0.0";

/** Lo más largo que se pide de movimientos: el rango que la página usa por defecto. */
export const MOVEMENT_WINDOW_DAYS = 90;

/** Los cuatro saldos de los movimientos; el «7000» es dólar MEP cobrado de un título. */
export const MOVEMENT_CURRENCIES = [
  "ARS",
  "USD",
  "USD_7000",
  "USD_CABLE",
] as const;
export type MovementCurrency = (typeof MOVEMENT_CURRENCIES)[number];

const instant = z.iso.datetime({ offset: false });

const valueDaySchema = z.strictObject({
  on: z.iso.date(),
  /** Lo que valía la cuenta al cierre, en dólares, según Balanz. */
  valueUsd: savingsDecimalSchema,
  /**
   * Lo ganado desde el comienzo del rango, según Balanz. `null` si el rango que se
   * pidió no llega a ese día.
   */
  gainUsd: savingsDecimalSchema.nullable(),
});
export type SavingsValueDay = z.infer<typeof valueDaySchema>;

export const savingsMovementSchema = z.strictObject({
  tradedOn: z.iso.date(),
  settledOn: z.iso.date(),
  /** El texto de Balanz, con su número de boleto o de recibo. */
  text: z.string().trim().min(1).max(200),
  ticker: z.string().trim().min(1).max(40).nullable(),
  instrumentType: z.string().trim().min(1).max(80).nullable(),
  quantity: savingsDecimalSchema,
  /** `-1` cuando la fila no es una operación: un costo, un cobro, un aporte. */
  price: savingsDecimalSchema,
  currency: z.enum(MOVEMENT_CURRENCIES),
  /** Con signo: negativo es plata que salió. */
  amount: savingsDecimalSchema,
});
export type SavingsMovement = z.infer<typeof savingsMovementSchema>;

const evolutionSchema = z.strictObject({
  part: z.literal("evolution"),
  capturedAt: instant,
  days: z
    .array(valueDaySchema)
    .min(1)
    .max(6_000)
    .refine(
      (days) =>
        days.every(({ on }, index) => index === 0 || days[index - 1]!.on < on),
      "days out of order",
    ),
});
export type SavingsEvolutionReading = z.infer<typeof evolutionSchema>;

const DAY_MS = 86_400_000;
const movementsSchema = z
  .strictObject({
    part: z.literal("movements"),
    capturedAt: instant,
    /** La ventana que se le pidió a Balanz, con los dos días adentro. */
    from: z.iso.date(),
    to: z.iso.date(),
    rows: z.array(savingsMovementSchema).max(2_000),
  })
  .refine(
    ({ from, to }) =>
      from <= to &&
      Date.parse(to) - Date.parse(from) < MOVEMENT_WINDOW_DAYS * DAY_MS,
    { message: "window not valid", path: ["from"] },
  );
export type SavingsMovementsReading = z.infer<typeof movementsSchema>;

export const savingsHistoryReadingSchema = z.union([
  evolutionSchema,
  movementsSchema,
]);
export type SavingsHistoryReading = z.infer<typeof savingsHistoryReadingSchema>;

export const savingsHistoryRequestSchema = z.strictObject({
  contract: z.literal(SAVINGS_HISTORY_VERSION),
  account: savingsAccountSchema,
  reading: savingsHistoryReadingSchema,
});
export type SavingsHistoryRequest = z.infer<typeof savingsHistoryRequestSchema>;

/**
 * `mass_change`: la ventana borraría demasiado de lo que ya había. No se escribió
 * nada, porque es más probable una respuesta cortada que una historia nueva.
 */
export const SAVINGS_HISTORY_OUTCOMES = [
  "recorded",
  "unchanged",
  "mass_change",
  "other_account",
] as const;
export type SavingsHistoryOutcome = (typeof SAVINGS_HISTORY_OUTCOMES)[number];

export const savingsHistoryResponseSchema = z.strictObject({
  contract: z.literal(SAVINGS_HISTORY_VERSION),
  outcome: z.enum(SAVINGS_HISTORY_OUTCOMES),
});
export type SavingsHistoryResponse = z.infer<
  typeof savingsHistoryResponseSchema
>;
