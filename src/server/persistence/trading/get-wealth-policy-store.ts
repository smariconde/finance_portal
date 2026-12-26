import "server-only";

import type { WealthPolicyStore } from "@/modules/wealth/application/wealth-policy-store";
import { createPostgresWealthPolicyStore } from "@/server/db/trading/postgres-wealth-policy-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: WealthPolicyStore | undefined;

export function getWealthPolicyStore(): WealthPolicyStore {
  store ??= createPostgresWealthPolicyStore(getTradingDatabaseConnection());
  return store;
}
