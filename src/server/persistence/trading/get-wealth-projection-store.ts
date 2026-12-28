import "server-only";

import type { WealthProjectionStore } from "@/modules/wealth/application/wealth-projection-store";
import { createPostgresWealthProjectionStore } from "@/server/db/trading/postgres-wealth-projection-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: WealthProjectionStore | undefined;

export function getWealthProjectionStore(): WealthProjectionStore {
  store ??= createPostgresWealthProjectionStore(getTradingDatabaseConnection());
  return store;
}
