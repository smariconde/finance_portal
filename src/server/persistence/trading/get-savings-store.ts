import "server-only";

import type { SavingsStore } from "@/modules/savings/application/savings-store";
import { createPostgresSavingsStore } from "@/server/db/trading/postgres-savings-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: SavingsStore | undefined;

export function getSavingsStore(): SavingsStore {
  store ??= createPostgresSavingsStore(getTradingDatabaseConnection());
  return store;
}
