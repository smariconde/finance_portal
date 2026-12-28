import "server-only";

import type { WealthAlertStore } from "@/modules/wealth/application/wealth-alert-delivery";
import { createPostgresWealthAlertStore } from "@/server/db/trading/postgres-wealth-alert-store";

import { getTradingDatabaseConnection } from "./get-trading-database";

let store: WealthAlertStore | undefined;

export function getWealthAlertStore(): WealthAlertStore {
  store ??= createPostgresWealthAlertStore(getTradingDatabaseConnection());
  return store;
}
