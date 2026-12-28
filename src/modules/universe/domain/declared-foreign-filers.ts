import { z } from "zod";

import { utcTimestampSchema } from "@/modules/temporal/domain/temporal-version";

/**
 * Emisores extranjeros que presentan 20-F y que el owner decidió seguir
 * (`F6-55`, [ADR 0087](../../../../docs/architecture/adr/0087-foreign-private-issuers.md)).
 *
 * Un 20-F se admite **sólo** por CIK declarado: nada se constituye a partir de
 * una lista ajena, y cada declaración dice en qué taxonomía y moneda reporta el
 * emisor y qué cotiza en EE. UU. Spotify cotiza su acción ordinaria en NYSE.
 *
 * `1.1.0` (`F6-58`): lo que cotiza puede ser un **ADS**, otro instrumento que la
 * acción, emitido por un depositario. La declaración nombra al depositario, la
 * clase subyacente y la razón exacta con su cita; de ahí salen la security del
 * recibo, la de la acción y el programa `adr` que las une. TSMC entra cuando haya
 * tasa libre de riesgo en TWD.
 *
 * `1.2.0` (`F6-56`): un 20-F puede venir en `us-gaap` (ASML), y la declaración
 * dice de dónde se leen sus notas (`annualReportText`).
 */
export const DECLARED_FOREIGN_FILERS_VERSION = "declared-foreign-filers-1.2.0";

/** Unidades de la razón: decimales canónicos positivos, nunca `number`. */
const ratioUnitsSchema = z.string().regex(/^[1-9][0-9]*(?:\.[0-9]+)?$/u);

/**
 * El depositario que emite los ADS. No tiene un CIK que el grafo use, así que su
 * ID es fijo y declarado acá, como los emisores de CEDEAR (ADR 0027).
 */
export const adrDepositarySchema = z.strictObject({
  legalEntityId: z.uuid(),
  legalName: z.string().trim().min(1).max(256),
  entityType: z.enum(["bank", "depositary"]),
  jurisdiction: z.string().regex(/^[A-Z]{2}$/u),
});

export type AdrDepositary = z.infer<typeof adrDepositarySchema>;

export const JPMORGAN_ADR_DEPOSITARY: AdrDepositary = Object.freeze(
  adrDepositarySchema.parse({
    legalEntityId: "b3ee1245-a341-44ec-ade6-27bc5caf7a06",
    legalName: "JPMorgan Chase Bank, N.A.",
    entityType: "bank",
    jurisdiction: "US",
  }),
);

export const listedDepositaryReceiptSchema = z.strictObject({
  kind: z.literal("depositary_receipt"),
  depositary: adrDepositarySchema,
  /** Clase de la acción subyacente, como la nombra el emisor. */
  underlyingShareClass: z.string().trim().min(1).max(32),
  /** `depositaryUnits` ADS representan `underlyingUnits` acciones. */
  depositaryUnits: ratioUnitsSchema,
  underlyingUnits: ratioUnitsSchema,
  /** Presentación que dice la razón, y su texto. */
  sourceDocumentId: z.string().trim().min(1).max(256),
  quote: z.string().trim().min(10).max(400),
});

export type ListedDepositaryReceipt = z.infer<
  typeof listedDepositaryReceiptSchema
>;

export const foreignFilerDeclarationSchema = z.strictObject({
  cik: z.string().regex(/^[0-9]{10}$/u),
  ticker: z.string().trim().min(1).max(12),
  annualForm: z.literal("20-F"),
  taxonomy: z.enum(["ifrs-full", "us-gaap"]),
  /**
   * De dónde salen las notas del informe anual: el documento HTML, o los
   * bloques de texto del instance XBRL cuando el HTML no se puede bajar por la
   * puerta de salida (`sec-xbrl-text-blocks-1.0.0`).
   */
  annualReportText: z.enum(["html", "xbrl_text_blocks"]),
  reportingCurrency: z.string().regex(/^[A-Z]{3}$/u),
  /**
   * La moneda en que Alpha Vantage publica su consenso, medida contra las
   * ventas de sus estados (`F6-58`): la fuente no la dice.
   */
  consensusCurrency: z.string().regex(/^[A-Z]{3}$/u),
  /**
   * País ISO de incorporación, de la carátula del 20-F: el de la tasa marginal
   * y del riesgo país del domicilio (decisión del owner del 2026-11-25).
   */
  domicileCountry: z.string().regex(/^[A-Z]{2}$/u),
  /** Lo que cotiza en EE. UU.: la acción misma, o un recibo con su razón. */
  listedInstrument: z.union([
    z.literal("ordinary_shares"),
    listedDepositaryReceiptSchema,
  ]),
  decidedBy: z.literal("owner"),
  declaredAt: utcTimestampSchema,
  rationale: z.string().trim().min(20).max(600),
});

export type ForeignFilerDeclaration = z.infer<
  typeof foreignFilerDeclarationSchema
>;

export const DECLARED_FOREIGN_FILERS: readonly ForeignFilerDeclaration[] =
  Object.freeze(
    [
      {
        cik: "0001639920",
        ticker: "SPOT",
        annualForm: "20-F",
        taxonomy: "ifrs-full",
        annualReportText: "html",
        reportingCurrency: "EUR",
        consensusCurrency: "EUR",
        domicileCountry: "LU",
        listedInstrument: "ordinary_shares",
        decidedBy: "owner",
        declaredAt: "2026-11-25T00:00:00.000Z",
        rationale:
          "Spotify Technology S.A. (Luxemburgo) presenta 20-F en IFRS y EUR y cotiza sus acciones ordinarias en NYSE; el owner decidió valuarla en EUR (ADR 0087).",
      },
      {
        cik: "0000353278",
        ticker: "NVO",
        annualForm: "20-F",
        taxonomy: "ifrs-full",
        annualReportText: "html",
        reportingCurrency: "DKK",
        consensusCurrency: "DKK",
        domicileCountry: "DK",
        listedInstrument: {
          kind: "depositary_receipt",
          depositary: JPMORGAN_ADR_DEPOSITARY,
          underlyingShareClass: "B",
          depositaryUnits: "1",
          underlyingUnits: "1",
          sourceDocumentId: "0000353278-26-000012",
          quote: "Each ADR represents one deposited Novo Nordisk B share",
        },
        decidedBy: "owner",
        declaredAt: "2026-12-28T00:00:00.000Z",
        rationale:
          "Novo Nordisk A/S (Dinamarca) presenta 20-F en IFRS y DKK y cotiza en NYSE un ADS de su acción B emitido por JPMorgan; el owner decidió valuarla en DKK (ADR 0087).",
      },
      {
        cik: "0000937966",
        ticker: "ASML",
        annualForm: "20-F",
        taxonomy: "us-gaap",
        annualReportText: "xbrl_text_blocks",
        reportingCurrency: "EUR",
        consensusCurrency: "EUR",
        domicileCountry: "NL",
        listedInstrument: "ordinary_shares",
        decidedBy: "owner",
        declaredAt: "2026-12-28T00:00:00.000Z",
        rationale:
          "ASML Holding N.V. (Países Bajos) presenta 20-F en US GAAP y EUR y cotiza en Nasdaq su acción ordinaria de registro neoyorquino, una a una con la de Ámsterdam; el owner decidió valuarla en EUR (ADR 0087).",
      },
    ].map((item) => foreignFilerDeclarationSchema.parse(item)),
  );

export function declaredForeignFiler(
  cik: string,
): ForeignFilerDeclaration | null {
  return DECLARED_FOREIGN_FILERS.find((item) => item.cik === cik) ?? null;
}

/** El recibo que cotiza por el emisor, o `null` si cotiza la acción misma. */
export function declaredDepositaryReceipt(
  cik: string,
): ListedDepositaryReceipt | null {
  const instrument = declaredForeignFiler(cik)?.listedInstrument;

  return instrument === undefined || instrument === "ordinary_shares"
    ? null
    : instrument;
}
