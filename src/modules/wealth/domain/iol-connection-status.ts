/**
 * Estado de una conexión con IOL (`iol-connection-status-1.1.0`).
 *
 * - `not_connected`: nunca se conectó, o se desconectó.
 * - `connected`: sirve para leer. La del MCP no dice cuándo vence.
 * - `expired`: pasó su vencimiento; hay que volver a conectar.
 * - `rejected`: IOL dejó de aceptarla.
 */
export const IOL_CONNECTION_STATUS_VERSION = "iol-connection-status-1.1.0";

export type IolConnectionStatus =
  "not_connected" | "connected" | "expired" | "rejected";

export function iolConnectionStatus(
  connection: {
    readonly refreshExpiresAt: string | null;
    readonly rejectedAt: string | null;
  } | null,
  now: string,
): IolConnectionStatus {
  if (connection === null) return "not_connected";
  if (connection.rejectedAt !== null) return "rejected";
  return connection.refreshExpiresAt !== null &&
    Date.parse(connection.refreshExpiresAt) <= Date.parse(now)
    ? "expired"
    : "connected";
}
