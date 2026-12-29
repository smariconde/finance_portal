/**
 * Las fuentes que hablan con una cuenta del owner o de un titular —Schwab
 * (ADR 0076) e IOL (ADR 0093)— cuentan su cuota y su kill switch en la base de
 * trading, no en la de análisis. CAFCI va con ellas: sus fondos se guardan al lado
 * de las cuentas y el patrimonio no depende de la otra base. Lo mismo la CNV y FIX,
 * con los balances y las calificaciones de los emisores. Los ahorros en Balanz (ADR
 * 0094) no salen a la red: se cuenta cada lectura que manda la extensión.
 */
export function isAccountSource(sourceId: string): boolean {
  return (
    sourceId.startsWith("schwab-") ||
    sourceId.startsWith("iol-") ||
    sourceId === "cafci-planilla" ||
    sourceId === "cnv-emisoras" ||
    sourceId === "fix-scr" ||
    sourceId === "balanz-ahorros"
  );
}
