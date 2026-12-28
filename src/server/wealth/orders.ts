import "server-only";

import type {
  AssistantOrders,
  OrderAccount,
} from "@/modules/owner-mcp/application/wealth-orders";
import {
  readOrders,
  requestOrder,
  type OrderDependencies,
} from "@/modules/wealth/application/order-service";
import { getTradingEgressFetch } from "@/server/egress/get-trading-egress-fetch";
import { getOrderRequestStore } from "@/server/persistence/trading/get-order-request-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

import { labelledHolders } from "./assistant";
import { iolRightsBlockedBy, rightsBlockedBy } from "./iol-connection";

/**
 * Las órdenes que pide el agente del owner (`F16-13`, ADR 0093). Sólo con el token
 * completo y sobre titulares que dieron permiso. Torii no muestra ninguna pantalla:
 * el titular confirma en la página de IOL.
 */
export function assistantOrders(): AssistantOrders {
  const dependencies: OrderDependencies = {
    egress: getTradingEgressFetch(),
    store: getOrderRequestStore(),
    now: () => new Date().toISOString(),
  };
  return {
    accounts: async (): Promise<readonly OrderAccount[]> =>
      labelledHolders(
        await getWealthHolderStore().listHolders(),
        dependencies.now(),
      ),
    canSend: () =>
      iolRightsBlockedBy("mcp").length === 0 &&
      rightsBlockedBy("iol-mcp-orders").length === 0,
    request: (input) => requestOrder(dependencies, input),
    list: (holderId) => readOrders(dependencies, holderId),
  };
}
