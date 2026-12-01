import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { PortfolioStore } from "@/modules/real-estate/application/portfolio-store";
import { createPostgresPortfolioStore } from "@/server/db/postgres-portfolio-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: PortfolioStore | undefined;

/** La cartera del owner (`F13-10`), sólo en modo `personal`. */
export function getPortfolioStore(): PortfolioStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "portfolio-store",
    () => createPostgresPortfolioStore(getRuntimeDatabase()),
  );
  return store;
}
