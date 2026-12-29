import type { AssetClass } from "./wealth-instrument";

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

/**
 * El ticker del logo de una tenencia (`holding-logo-ticker-1.0.0`). El registro
 * sólo conoce las empresas que ya están en el grafo; para las demás alcanza el
 * símbolo de BYMA, que es el ticker de EE. UU. en 410 de los 414 programas que lo
 * publican (Comafi y Caja de Valores, 2026-12-29). Es un dibujo: no identifica
 * una empresa ni le da sector o valuación. `null`: se dibujan sus iniciales.
 */
export const HOLDING_LOGO_TICKER_VERSION = "holding-logo-ticker-1.0.0";

const LOGO_TICKER_EXCEPTIONS: ReadonlyMap<string, string | null> = new Map([
  // Comafi no publica el símbolo local de Berkshire; el grafo lo escribe así.
  ["BRKB", "BRK-B"],
  // Adidas cotiza en Fráncfort, y `SI` era Silvergate: en EE. UU. son de otros.
  ["ADS", null],
  ["SI", null],
]);

export function holdingLogoTicker(
  holding: { readonly symbol: string; readonly assetClass: AssetClass },
  company: CedearCompany | null,
): string | null {
  if (company !== null) return company.ticker;
  if (holding.assetClass !== "cedear" && holding.assetClass !== "cedear_etf")
    return null;
  const declared = LOGO_TICKER_EXCEPTIONS.get(holding.symbol);
  return declared === undefined ? holding.symbol : declared;
}
