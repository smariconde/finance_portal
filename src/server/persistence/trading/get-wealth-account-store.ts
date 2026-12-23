import "server-only";

import type { WealthAccountStore } from "@/modules/wealth/application/wealth-account-store";
import { createPostgresWealthAccountStore } from "@/server/db/trading/postgres-wealth-account-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: WealthAccountStore | undefined;

export function getWealthAccountStore(): WealthAccountStore {
  store ??= createPostgresWealthAccountStore(getTradingDatabaseConnection());
  return store;
}
