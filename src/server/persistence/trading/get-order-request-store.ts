import "server-only";

import type { OrderRequestStore } from "@/modules/wealth/application/order-request-store";
import { createPostgresOrderRequestStore } from "@/server/db/trading/postgres-order-request-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: OrderRequestStore | undefined;

export function getOrderRequestStore(): OrderRequestStore {
  store ??= createPostgresOrderRequestStore(getTradingDatabaseConnection());
  return store;
}
