import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { ThesisStore } from "@/modules/real-estate/application/thesis-store";
import { createPostgresThesisStore } from "@/server/db/postgres-thesis-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: ThesisStore | undefined;

/** Las tesis del owner (`F13-17`), sólo en modo `personal`. */
export function getThesisStore(): ThesisStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "thesis-store",
    () => createPostgresThesisStore(getRuntimeDatabase()),
  );
  return store;
}
