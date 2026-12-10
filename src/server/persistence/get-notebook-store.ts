import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { NotebookStore } from "@/modules/assistant-notebook/application/notebook-store";
import { createPostgresNotebookStore } from "@/server/db/postgres-assistant-notebook-store";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

let store: NotebookStore | undefined;

/** El cuaderno del asistente (`F14-05`), sólo en modo `personal`. */
export function getNotebookStore(): NotebookStore {
  if (store) return store;
  store = selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "assistant-notebook-store",
    () => createPostgresNotebookStore(getRuntimeDatabase()),
  );
  return store;
}
