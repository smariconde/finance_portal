/**
 * Las fuentes que hablan con una cuenta del owner o de un titular —Schwab
 * (ADR 0076) e IOL (ADR 0093)— cuentan su cuota y su kill switch en la base de
 * trading, no en la de análisis.
 */
export function isAccountSource(sourceId: string): boolean {
  return sourceId.startsWith("schwab-") || sourceId.startsWith("iol-");
}
