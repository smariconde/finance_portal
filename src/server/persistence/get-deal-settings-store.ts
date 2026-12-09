import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { DealSettingsStore } from "@/modules/real-estate/application/deal-settings-store";
import { createPostgresDealSettingsStore } from "@/server/db/postgres-deal-settings-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: DealSettingsStore | undefined;

/** Los parámetros del owner para inmuebles (`F13-32`), sólo en modo `personal`. */
export function getDealSettingsStore(): DealSettingsStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "deal-settings-store",
    () => createPostgresDealSettingsStore(getRuntimeDatabase()),
  );
  return store;
}
