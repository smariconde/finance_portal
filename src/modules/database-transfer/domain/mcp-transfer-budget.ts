/**
 * El tope de bytes por día del MCP (`F15-05`, ADR 0090). El de pedidos
 * (`portal-mcp`, 500 por día) no acota la transferencia: el 2026-12-11 un
 * agente consultando `properties` llevó la base de Neon por encima de los
 * 5 GB del mes. Lo que el MCP ya leyó hoy de la base, medido en el socket,
 * decide si entra un pedido más; el resto del portal sigue igual.
 */
export const MCP_TRANSFER_BUDGET_VERSION = "mcp-transfer-budget-1.0.0";

/**
 * 50 MB por día: un día normal del portal entero cabe en ~115 MB para llegar
 * a 3,5 GB por mes, y una consulta del asistente baja hoy entre 3 y 140 KB.
 */
export const MCP_DAILY_TRANSFER_BYTES = 50_000_000;

export type McpTransferDecision =
  | { readonly allowed: true; readonly usedBytes: number }
  | {
      readonly allowed: false;
      readonly reason: "transfer_budget_exhausted";
      readonly usedBytes: number;
      readonly limitBytes: number;
    };

/** Un pedido entra mientras lo de hoy esté por debajo del tope. */
export function decideMcpTransfer(usedBytes: number): McpTransferDecision {
  return usedBytes < MCP_DAILY_TRANSFER_BYTES
    ? { allowed: true, usedBytes }
    : {
        allowed: false,
        reason: "transfer_budget_exhausted",
        usedBytes,
        limitBytes: MCP_DAILY_TRANSFER_BYTES,
      };
}
