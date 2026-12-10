import "server-only";

import { headers } from "next/headers";

import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import {
  mcpConnection,
  type McpConnection,
} from "@/modules/owner-mcp/domain/mcp-connection";

/**
 * La conexión del MCP para `/configuracion` (`F14-09`): lee el entorno y el
 * `Host` del pedido —sólo cuenta fuera de Vercel y si es local—. Nunca abre
 * una base ni devuelve un valor secreto.
 */
export async function readMcpConnection(
  health: ConfigHealth,
): Promise<McpConnection> {
  const requestHeaders = await headers();
  return mcpConnection(process.env, health, requestHeaders.get("host"));
}
