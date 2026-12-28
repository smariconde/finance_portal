import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import type {
  AssistantOrders,
  OrderAccount,
} from "@/modules/owner-mcp/application/wealth-orders";
import {
  readOrders,
  requestOrder,
} from "@/modules/wealth/application/order-service";
import { createInMemoryOrderRequestStore } from "@/modules/wealth/infrastructure/in-memory-order-request-store";
import { syntheticMcpBodies as bodies } from "@/modules/wealth/infrastructure/synthetic-iol-account";

/** Lo que rechaza el IOL inventado: comprar, porque a nadie le alcanza el saldo. */
export const SYNTHETIC_REJECTION = "SYN-ORD-0007";
export const SYNTHETIC_LINK =
  "https://mcp.invertironline.com/confirm/enlace-sintetico";

/**
 * Las órdenes sobre las cuentas inventadas (`F16-13`): el servicio real contra un IOL
 * de mentira. El Titular A opera con confirmación y el B está en sólo lectura.
 */
export function syntheticOrders(
  now: string,
  accounts: readonly OrderAccount[] = [
    {
      holderId: "a",
      label: "Titular A",
      allowed: true,
      connection: "connected",
    },
    {
      holderId: "b",
      label: "Titular B",
      allowed: true,
      connection: "connected",
    },
  ],
): AssistantOrders {
  const egress: EgressFetch = async ({ body, credentialSubject }) => {
    const { params } = JSON.parse(new TextDecoder().decode(body)) as {
      params: { name: string; arguments: { side?: string } };
    };
    const answer =
      params.name === "get_access_mode"
        ? bodies.mode(credentialSubject === "a" ? "manual" : "read_only")
        : params.name === "get_activities"
          ? bodies.activities([], [])
          : params.arguments.side === "buy"
            ? bodies.orderRejected(
                SYNTHETIC_REJECTION,
                "No hay saldo suficiente para esta operación.",
              )
            : bodies.orderLink(
                SYNTHETIC_LINK,
                new Date(Date.parse(now) + 180_000).toISOString(),
              );
    return {
      status: 200,
      body: answer,
      byteLength: answer.byteLength,
      fetchedAt: now,
      retryAfter: null,
    };
  };
  const dependencies = {
    egress,
    store: createInMemoryOrderRequestStore(),
    now: () => now,
  };
  return {
    accounts: async () => accounts,
    canSend: () => true,
    request: (input) => requestOrder(dependencies, input),
    list: (holderId) => readOrders(dependencies, holderId),
  };
}
