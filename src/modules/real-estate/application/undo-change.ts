import { ownerUndo } from "../domain/change-provenance";
import { NO_SETTINGS } from "../domain/deal-settings";
import { definitionOf } from "../domain/real-estate-thesis";
import type { DealSettingsStore } from "./deal-settings-store";
import type { ThesisStore } from "./thesis-store";

/**
 * «Deshacer» del owner (`change-provenance-1.0.0`, `F14-06`): una revisión
 * nueva con los valores de la anterior a la que se deshace, que la nombra.
 * Sólo se deshace la última; si otra se guardó en el medio, `conflict`.
 */
export type UndoResult = "recorded" | "conflict" | "not_found";

export async function undoDealSettings(
  store: DealSettingsStore,
  revision: number,
  at: string,
): Promise<UndoResult> {
  const [latest, previous] = await store.list(2);
  if (latest === undefined || latest.revision !== revision) return "conflict";
  const result = await store.append(
    revision,
    previous?.settings ?? NO_SETTINGS,
    at,
    ownerUndo(revision),
  );
  return result === "recorded" ? "recorded" : "conflict";
}

/**
 * Deshacer la primera revisión de una tesis es archivarla: antes no existía,
 * y nada se borra.
 */
export async function undoThesis(
  store: ThesisStore,
  thesisId: string,
  revision: number,
  at: string,
): Promise<UndoResult> {
  const current = await store.readRevision(thesisId, revision);
  if (current === null) return "not_found";
  const previous =
    revision > 1 ? await store.readRevision(thesisId, revision - 1) : null;
  const definition =
    previous === null
      ? { ...definitionOf(current), archived: true }
      : definitionOf(previous);
  const result = await store.append(thesisId, definition, at, {
    provenance: ownerUndo(revision),
    baseRevision: revision,
  });
  if (result.result === "unknown_thesis") return "not_found";
  return result.result === "recorded" ? "recorded" : "conflict";
}
