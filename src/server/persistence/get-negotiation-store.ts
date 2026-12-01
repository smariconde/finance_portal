import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { NegotiationStore } from "@/modules/real-estate/application/negotiation-store";
import { createPostgresNegotiationStore } from "@/server/db/postgres-negotiation-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: NegotiationStore | undefined;

/** El registro de negociación del owner (`F13-09`), sólo en modo `personal`. */
export function getNegotiationStore(): NegotiationStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "negotiation-store",
    () => createPostgresNegotiationStore(getRuntimeDatabase()),
  );
  return store;
}
