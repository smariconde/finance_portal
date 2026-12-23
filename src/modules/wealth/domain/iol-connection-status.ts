/**
 * Estado de la conexión de un titular (`iol-connection-status-1.0.0`).
 *
 * - `not_connected`: nunca se conectó, o se desconectó.
 * - `connected`: el refresh token vence en más de tres días.
 * - `expiring`: vence en tres días o menos.
 * - `expired`: venció; sólo el titular la renueva, con su contraseña.
 * - `rejected`: IOL dejó de aceptarlo antes de esa fecha.
 */
export const IOL_CONNECTION_STATUS_VERSION = "iol-connection-status-1.0.0";
export const IOL_EXPIRY_WARNING_MS = 3 * 24 * 60 * 60 * 1000;

export type IolConnectionStatus =
  "not_connected" | "connected" | "expiring" | "expired" | "rejected";

export function iolConnectionStatus(
  connection: {
    readonly refreshExpiresAt: string;
    readonly rejectedAt: string | null;
  } | null,
  now: string,
): IolConnectionStatus {
  if (connection === null) return "not_connected";
  if (connection.rejectedAt !== null) return "rejected";
  const left = Date.parse(connection.refreshExpiresAt) - Date.parse(now);
  if (left <= 0) return "expired";
  return left <= IOL_EXPIRY_WARNING_MS ? "expiring" : "connected";
}
