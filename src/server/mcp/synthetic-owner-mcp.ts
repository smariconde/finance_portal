import "server-only";

import { randomUUID } from "node:crypto";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  MCP_ACCESS_TOKEN_VARIABLE,
  parseMcpAccessToken,
} from "@/modules/owner-mcp/domain/mcp-access-token";
import { syntheticOrders } from "@/modules/owner-mcp-evals/infrastructure/synthetic-orders";
import type { SyntheticPortal } from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import {
  syntheticChangeStores,
  syntheticEngineReaders,
  syntheticNotebook,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";

import { handleOwnerMcpRequest } from "./handle-owner-mcp-request";

/**
 * El MCP del owner sobre el portal sintético, para los evals (`F14-01`): las
 * mismas puertas y herramientas que `/mcp`, con datos inventados. Ninguna ruta
 * lo importa: lo levanta `pnpm mcp:eval` en `127.0.0.1`, sin base ni cuota.
 */
export function createSyntheticOwnerMcp(
  portal: SyntheticPortal,
  options: { readonly token: string; readonly hostname: string },
): (request: Request) => Promise<Response> {
  const token = parseMcpAccessToken(options.token);
  if (!token.ok) throw new Error("the eval token must parse");
  const health = getConfigHealth({
    APP_MODE: "personal",
    APP_RUNTIME_ACCESS: "local",
    // Nunca se abre: los lectores de abajo son los únicos que el MCP ve.
    DATABASE_URL: "postgres://synthetic@127.0.0.1:1/synthetic",
    [MCP_ACCESS_TOKEN_VARIABLE]: options.token,
  });

  // Un cuaderno por pedido: lo que una pregunta anota no llega a la siguiente.
  const orders = syntheticOrders(portal.now);
  return (request) => {
    const notebook = syntheticNotebook(portal);
    const changes = syntheticChangeStores();
    return handleOwnerMcpRequest(request, {
      health,
      tokenDigests: { full: token.digest, read: null },
      allowedHostnames: [options.hostname],
      budget: {
        consume: async () => ({ status: "allowed", used: 1, remaining: 1 }),
      },
      readers: () => syntheticEngineReaders(portal, notebook, changes),
      notebook: () => notebook,
      propertyChanges: () => changes,
      // Las cuentas inventadas siempre están al día.
      refreshAccounts: () => async () => ({
        state: "up_to_date",
        read: 0,
        failures: [],
      }),
      orders: () => orders,
      registry: DEMO_SOURCE_REGISTRY,
      requestId: randomUUID(),
      now: () => performance.now(),
      clock: () => portal.now,
      log: () => undefined,
    });
  };
}
