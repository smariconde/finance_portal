import { z } from "zod";

/**
 * El registro de una negociación (`F13-09`, ADR 0089 Decisión 9,
 * `docs/real-estate/market-model.md` §12): lo que el owner anota de una
 * negociación que él lleva. El portal no contacta a nadie ni escribe
 * mensajes; sólo guarda ofertas, contraofertas, el caso elegido y el
 * resultado, como entradas append-only de un aviso (`re_negotiation`).
 *
 * Una entrada es de tres clases:
 *
 * - `case`: el owner elige con qué caso negocia. El servidor congela la cifra
 *   del caso en ese instante —versión, hash de entradas y precio de compra
 *   máximo—, así el punto de retirada no se mueve solo mientras dura la
 *   negociación; elegirlo de nuevo lo pone al día.
 * - `offer`: una oferta del owner o una contraoferta del vendedor, con fecha,
 *   monto, moneda y condiciones en texto plano.
 * - `outcome`: el estado de la negociación (`open`, `accepted`, `rejected`,
 *   `withdrawn`). Vale la última; sin ninguna, está abierta.
 */
export const NEGOTIATION_LOG_VERSION = "negotiation-log-1.0.0";

export const NEGOTIATION_CASES = [
  "livein",
  "flip",
  "develop",
  "expand",
  "parking",
] as const;
export type NegotiationCase = (typeof NEGOTIATION_CASES)[number];

export const NEGOTIATION_PARTIES = ["owner", "seller"] as const;
export type NegotiationParty = (typeof NEGOTIATION_PARTIES)[number];

export const NEGOTIATION_OUTCOMES = [
  "open",
  "accepted",
  "rejected",
  "withdrawn",
] as const;
export type NegotiationOutcome = (typeof NEGOTIATION_OUTCOMES)[number];

export const NEGOTIATION_CURRENCIES = ["USD", "ARS"] as const;
export type NegotiationCurrency = (typeof NEGOTIATION_CURRENCIES)[number];

export const CONDITIONS_MAX_LENGTH = 280;

/** La cifra del caso elegido, congelada al elegirlo. */
export type FrozenCase = {
  readonly dealCase: NegotiationCase;
  readonly version: string;
  readonly inputHash: string;
  /** El precio de compra más alto que el caso tolera, en dólares. */
  readonly maxPurchaseUsd: number;
  /** Lo que pedía el aviso al elegirlo, en dólares. */
  readonly askingUsd: number;
};

export type NegotiationOffer = {
  readonly party: NegotiationParty;
  /** Decimal canónico, positivo, hasta dos decimales. */
  readonly amount: string;
  readonly currency: NegotiationCurrency;
  readonly occurredOn: string;
  readonly conditions: string | null;
};

export type NegotiationEntry = {
  readonly sequence: number;
  readonly recordedAt: string;
} & (
  | { readonly kind: "case"; readonly frozen: FrozenCase }
  | ({ readonly kind: "offer" } & NegotiationOffer)
  | {
      readonly kind: "outcome";
      readonly outcome: NegotiationOutcome;
      readonly occurredOn: string;
    }
);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/u)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "invalid_date");

/** Un monto positivo, hasta 12 enteros y dos decimales, sin ceros a la izquierda. */
const amount = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/u)
  .refine((value) => Number(value) > 0, "non_positive_amount");

/**
 * Texto plano: sin controles salvo tabulador y saltos de línea, que se
 * colapsan a un espacio; vacío es «sin condiciones».
 */
const conditions = z
  .string()
  .max(CONDITIONS_MAX_LENGTH)
  .refine(
    (value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value),
    "control_char",
  )
  .transform((value) => {
    const trimmed = value.trim().replace(/\s+/gu, " ");
    return trimmed === "" ? null : trimmed;
  });

const listing = z.string().min(3).max(96);

/**
 * Lo que la Server Action acepta: un esquema cerrado por clase. La cifra del
 * caso nunca viaja desde el navegador: el servidor la calcula con lo
 * guardado.
 */
export const negotiationRequestSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("case"),
      listing,
      dealCase: z.enum(NEGOTIATION_CASES),
    })
    .strict(),
  z
    .object({
      kind: z.literal("offer"),
      listing,
      party: z.enum(NEGOTIATION_PARTIES),
      amount,
      currency: z.enum(NEGOTIATION_CURRENCIES),
      occurredOn: isoDate,
      conditions,
    })
    .strict(),
  z
    .object({
      kind: z.literal("outcome"),
      listing,
      outcome: z.enum(NEGOTIATION_OUTCOMES),
      occurredOn: isoDate,
    })
    .strict(),
]);

export type NegotiationRequest = z.output<typeof negotiationRequestSchema>;

/** Lo que el owner puede anotar, sin la clave del aviso. */
export type NegotiationEntryInput =
  | { readonly kind: "case"; readonly frozen: FrozenCase }
  | ({ readonly kind: "offer" } & NegotiationOffer)
  | {
      readonly kind: "outcome";
      readonly outcome: NegotiationOutcome;
      readonly occurredOn: string;
    };

export type NegotiationState = {
  readonly version: typeof NEGOTIATION_LOG_VERSION;
  readonly status: NegotiationOutcome;
  /** El último caso elegido, o `null` si el owner no eligió ninguno. */
  readonly chosenCase: FrozenCase | null;
  /** Ofertas y contraofertas por fecha y, en el mismo día, por orden de carga. */
  readonly offers: readonly (NegotiationOffer & {
    readonly sequence: number;
  })[];
  readonly entries: number;
};

/** Lee el registro de un aviso, en el orden en que se cargó. */
export function foldNegotiation(
  entries: readonly NegotiationEntry[],
): NegotiationState {
  const ordered = [...entries].sort((a, b) => a.sequence - b.sequence);
  let status: NegotiationOutcome = "open";
  let chosenCase: FrozenCase | null = null;
  const offers: (NegotiationOffer & { sequence: number })[] = [];
  for (const entry of ordered) {
    if (entry.kind === "case") chosenCase = entry.frozen;
    else if (entry.kind === "outcome") status = entry.outcome;
    else
      offers.push({
        sequence: entry.sequence,
        party: entry.party,
        amount: entry.amount,
        currency: entry.currency,
        occurredOn: entry.occurredOn,
        conditions: entry.conditions,
      });
  }
  offers.sort((a, b) =>
    a.occurredOn === b.occurredOn
      ? a.sequence - b.sequence
      : a.occurredOn < b.occurredOn
        ? -1
        : 1,
  );
  return {
    version: NEGOTIATION_LOG_VERSION,
    status,
    chosenCase,
    offers,
    entries: ordered.length,
  };
}

/** `true` si la entrada no cambia nada: el mismo caso con la misma cifra o el mismo estado. */
export function isRedundantEntry(
  state: NegotiationState,
  input: NegotiationEntryInput,
): boolean {
  if (input.kind === "case")
    return (
      state.chosenCase !== null &&
      state.chosenCase.dealCase === input.frozen.dealCase &&
      state.chosenCase.inputHash === input.frozen.inputHash
    );
  if (input.kind === "outcome") return state.status === input.outcome;
  return false;
}
