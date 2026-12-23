/** La empresa detrás de un CEDEAR, resuelta por el registro (`cedear-company-1.0.0`). */
export const CEDEAR_COMPANY_VERSION = "cedear-company-1.0.0";

export type CedearCompany = {
  /** El símbolo de BYMA con el que se preguntó. */
  readonly symbol: string;
  /** El ticker de la empresa en EE. UU. */
  readonly ticker: string;
  readonly sector: { readonly code: string; readonly label: string } | null;
  readonly valued: boolean;
};
