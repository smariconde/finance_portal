import { z } from "zod";

/**
 * Lo que la extensión de Ahorros le manda a Torii (`savings-reading-1.0.0`,
 * [ADR 0094](../../../../docs/architecture/adr/0094-personal-savings-balanz-extension.md)):
 * la cartera de Balanz, ya reducida. Es cerrado: un campo de más, uno de menos o un
 * número que no es un decimal rechaza la lectura entera. Lo comparten el service
 * worker y el servidor, así que no importa nada con el alias `@`.
 */
export const SAVINGS_READING_VERSION = "savings-reading-1.0.0";

/**
 * El ID de la extensión desempaquetada, fijo porque el manifest declara su `key`
 * pública. El endpoint acepta sólo ese `Origin`; la clave privada no existe.
 */
export const SAVINGS_EXTENSION_ID = "ibgebinnpaffdohbamklibnapngdmeam";
export const SAVINGS_EXTENSION_ORIGIN = `chrome-extension://${SAVINGS_EXTENSION_ID}`;
export const SAVINGS_EXTENSION_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzKTqvXskg0W9c+k2/K0trPyvlX6Cu/+/WTFct2SbBB0NkChjQQpJw8mj00I++xtp0Oo21Vs7T9YK9FV7k16JF5AtT1CbPTfTvAxH+bWBqslhtZB+2cf/cV3LSzZLaIf8eP53iBuxHm+TC6546u2TZ1L6v9NccXyVe34ii8e6EY+ZdEtfXifaBqmLNrHr+zxBblc/dmqWku1z/9ho7QsoUEXTncKkZbUjyVStjG8XGNOUbhN1SZaXjPxnb0gzAEZeA+dXH6Wv5dQD6sKlA/SVnhH/+rLy5tkHUO/ewBSZboMOd7ywCWZyzhSXYSnayNZ6pq0YhYTggBqtJQfHoDH+1wIDAQAB";

/** Compartidos con `savings-history.ts`. */
export const savingsDecimalSchema = z
  .string()
  .regex(/^-?(?:0|[1-9]\d{0,17})(?:\.\d{1,24})?$/u);
const decimal = savingsDecimalSchema;
const positive = decimal.refine(
  (value) => !value.startsWith("-") && /[1-9]/u.test(value),
  "not positive",
);
const text = z.string().trim().min(1).max(200);

/** Los tres saldos que Balanz separa: el cable no vale lo mismo que el MEP. */
export const SAVINGS_CURRENCIES = ["ARS", "USD", "USD_CABLE"] as const;
export type SavingsCurrency = (typeof SAVINGS_CURRENCIES)[number];

const positionSchema = z.strictObject({
  /** `Cedears`, `Bonos`…, como lo escribe Balanz. */
  type: text,
  ticker: z.string().trim().min(1).max(40),
  name: text,
  /** La moneda que Balanz le pone al instrumento, no en la que paga. */
  currency: text,
  quantity: decimal,
  /** Lo que sigue, en pesos. Balanz redondea los valores al peso. */
  price: decimal,
  valueArs: decimal,
  costArs: decimal,
  unrealizedArs: decimal,
});
export type SavingsPosition = z.infer<typeof positionSchema>;

const cashSchema = z
  .strictObject({
    currency: z.enum(SAVINGS_CURRENCIES),
    /** Puede ser negativo: una compra que todavía no se pagó. */
    amount: decimal,
    /** Pesos por cada unidad; 1 en pesos. */
    rateArs: positive,
  })
  .refine((row) => row.currency !== "ARS" || row.rateArs === "1", {
    message: "pesos have no rate",
    path: ["rateArs"],
  });
export type SavingsCash = z.infer<typeof cashSchema>;

/** Lo que se guarda: la lectura sin el número de cuenta. */
export const savingsPortfolioReadingSchema = z.strictObject({
  capturedAt: z.iso.datetime({ offset: false }),
  /** El día de Buenos Aires que se le pidió a Balanz. */
  on: z.iso.date(),
  /** El total que muestra Balanz, contra el que se controla el de Torii. */
  totalArs: decimal,
  /** El del cierre anterior y lo que entró o salió hoy, según Balanz. */
  previousTotalArs: decimal,
  movementsArs: decimal,
  mep: positive,
  positions: z.array(positionSchema).max(500),
  cash: z
    .array(cashSchema)
    .max(SAVINGS_CURRENCIES.length)
    .refine(
      (rows) => new Set(rows.map((row) => row.currency)).size === rows.length,
      "repeated currency",
    ),
});
export type SavingsPortfolioReading = z.infer<
  typeof savingsPortfolioReadingSchema
>;

/** Sólo para reconocer la cuenta: Torii guarda su HMAC. */
export const savingsAccountSchema = z.string().regex(/^\d{3,12}$/u);

export const savingsReadingRequestSchema = z.strictObject({
  contract: z.literal(SAVINGS_READING_VERSION),
  account: savingsAccountSchema,
  reading: savingsPortfolioReadingSchema,
});
export type SavingsReadingRequest = z.infer<typeof savingsReadingRequestSchema>;

/**
 * `recorded` guardó el día; `unchanged` y `older` no escribieron nada;
 * `other_account` es una cuenta distinta de la que ya se sigue.
 */
export const SAVINGS_OUTCOMES = [
  "recorded",
  "unchanged",
  "older",
  "other_account",
] as const;
export type SavingsOutcome = (typeof SAVINGS_OUTCOMES)[number];

export const savingsResponseSchema = z.strictObject({
  contract: z.literal(SAVINGS_READING_VERSION),
  outcome: z.enum(SAVINGS_OUTCOMES),
});
export type SavingsResponse = z.infer<typeof savingsResponseSchema>;
