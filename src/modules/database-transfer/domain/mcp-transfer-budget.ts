/**
 * El tope de bytes por día del MCP (`F15-05`, ADR 0090). El de pedidos
 * (`portal-mcp`, 500 por día) no acota la transferencia: el 2026-12-11 un
 * agente consultando `properties` llevó la base de Neon por encima de los
 * 5 GB del mes. Lo que el MCP ya leyó hoy de la base, medido en el socket,
 * decide si entra un pedido más; el resto del portal sigue igual.
 */
export const MCP_TRANSFER_BUDGET_VERSION = "mcp-transfer-budget-1.1.0";

/**
 * 300 MB por día desde `1.1.0` (`F15-27`). Con 50 MB el owner se quedaba sin
 * MCP después de una veintena de consultas: 55 MB el 2026-12-28 y 64 MB el 29.
 * El tope existe para frenar a un agente en loop, no el uso de un día: un día
 * desbocado cuesta el 6 % del mes de 5 GB, y Telegram avisa al 70 % y al 90 %.
 */
export const MCP_DAILY_TRANSFER_BYTES = 300_000_000;

export type McpTransferDecision =
  | { readonly allowed: true; readonly usedBytes: number }
  | {
      readonly allowed: false;
      readonly reason: "transfer_budget_exhausted";
      readonly usedBytes: number;
      readonly limitBytes: number;
    };

/** Desde acá el agente lee el aviso en cada respuesta, no sólo al empezar. */
export const MCP_USAGE_NOTICE_PCT = 70;

/** Lo gastado del día como lo lee el agente (`F15-28`). */
export type McpDailyUsage = {
  readonly usedMb: number;
  readonly limitMb: number;
  readonly usedPct: number;
  readonly level: "ok" | "high" | "exhausted";
  /** El cupo es por día UTC: vuelve a las 21:00 de Buenos Aires. */
  readonly resetsAt: string;
};

/** El próximo día UTC, cuando el cupo vuelve a cero. */
export function mcpUsageResetsAt(now: string): string {
  const midnight = new Date(now);
  midnight.setUTCHours(24, 0, 0, 0);
  return midnight.toISOString();
}

export function mcpDailyUsage(usedBytes: number, now: string): McpDailyUsage {
  const share = (usedBytes / MCP_DAILY_TRANSFER_BYTES) * 100;
  return {
    usedMb: Math.round(usedBytes / 100_000) / 10,
    limitMb: MCP_DAILY_TRANSFER_BYTES / 1_000_000,
    // Hacia abajo: 99,9 % todavía entra y no se lee como agotado.
    usedPct: Math.floor(share),
    level: !decideMcpTransfer(usedBytes).allowed
      ? "exhausted"
      : share >= MCP_USAGE_NOTICE_PCT
        ? "high"
        : "ok",
    resetsAt: mcpUsageResetsAt(now),
  };
}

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
