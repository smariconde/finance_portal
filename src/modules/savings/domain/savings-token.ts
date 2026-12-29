/**
 * El secreto de `POST /api/ahorros/lectura` (ADR 0094): `SAVINGS_TOKEN`, con la misma
 * regla que `MCP_ACCESS_TOKEN` y `CAPTURE_TOKEN` pero otro valor. El que escribe la
 * cartera no lee nada ni escribe avisos.
 */
export const SAVINGS_TOKEN_VARIABLE = "SAVINGS_TOKEN";
