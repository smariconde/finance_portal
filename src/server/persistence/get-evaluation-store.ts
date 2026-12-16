import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { EvaluationStore } from "@/modules/real-estate/application/evaluation-store";
import { createPostgresEvaluationStore } from "@/server/db/postgres-evaluation-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedEvaluationStore } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let store: EvaluationStore | undefined;

/** Las corridas de evaluación de inmuebles (`F15-03`), sólo en modo `personal`. */
export function getEvaluationStore(): EvaluationStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "evaluation-store",
    () =>
      cachedEvaluationStore(
        createPostgresEvaluationStore(getRuntimeDatabase()),
        getRuntimeReadCache(),
      ),
  );
  return store;
}
