import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { TransferStore } from "@/modules/database-transfer/application/transfer-store";
import { createPostgresTransferStore } from "@/server/db/postgres-transfer-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: TransferStore | undefined;

/** La transferencia de la base por día (`F15-05`), sólo en modo `personal`. */
export function getTransferStore(): TransferStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "transfer-store",
    () => createPostgresTransferStore(getRuntimeDatabase()),
  );
  return store;
}
