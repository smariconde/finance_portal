import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { AlertDeliveryStore } from "@/modules/real-estate/application/real-estate-alert-delivery";
import { createPostgresAlertDeliveryStore } from "@/server/db/postgres-alert-delivery-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: AlertDeliveryStore | undefined;

/** Las entregas de alertas de inmuebles (`F15-04`), sólo en modo `personal`. */
export function getAlertDeliveryStore(): AlertDeliveryStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "alert-delivery-store",
    () => createPostgresAlertDeliveryStore(getRuntimeDatabase()),
  );
  return store;
}
