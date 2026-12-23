import { z } from "zod";

/**
 * Un titular del patrimonio (`wealth-holder-1.0.0`, ADR 0093, sección 1): una
 * fila con su nombre, su cuenta y la moneda en la que opera. No es un usuario:
 * Torii sigue sin login propio.
 */
export const WEALTH_HOLDER_VERSION = "wealth-holder-1.0.0";

/** La vista suma pocas cuentas del mismo grupo; esto frena un bucle, no al owner. */
export const WEALTH_HOLDER_LIMIT = 4;

export const holderIdSchema = z.uuid();

/** Con qué se paga en la cuenta; no dice en qué está expuesta (sección 4). */
export const operatingCurrencySchema = z.enum(["ARS", "USD"]);
export type OperatingCurrency = z.infer<typeof operatingCurrencySchema>;

export const holderNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u, "A holder name has no control characters.");

export const holderFieldsSchema = z
  .object({ name: holderNameSchema, currency: operatingCurrencySchema })
  .strict();
export type HolderFields = z.infer<typeof holderFieldsSchema>;
