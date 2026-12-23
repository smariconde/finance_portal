import "server-only";

import type { WealthHolderStore } from "@/modules/wealth/application/wealth-holder-store";
import { createPostgresWealthHolderStore } from "@/server/db/trading/postgres-wealth-holder-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: WealthHolderStore | undefined;

export function getWealthHolderStore(): WealthHolderStore {
  store ??= createPostgresWealthHolderStore(getTradingDatabaseConnection());
  return store;
}
