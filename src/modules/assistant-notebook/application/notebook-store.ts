import type { Note, NoteDraft } from "../domain/assistant-notebook";

/**
 * El cuaderno guardado (`assistant_notes`, `F14-05`): notas que sólo se
 * agregan, numeradas en orden, y su archivo como filas aparte.
 */
export type NotebookStore = {
  /** Todas, de la más nueva a la más vieja, con su último archivo. */
  readonly list: () => Promise<readonly Note[]>;
  /** Agrega una nota y devuelve su número. */
  readonly append: (draft: NoteDraft, writtenAt: string) => Promise<Note>;
  /** Archiva o devuelve una nota; `not_found` si no existe. */
  readonly setArchived: (
    number: number,
    archived: boolean,
    recordedAt: string,
  ) => Promise<"recorded" | "unchanged" | "not_found">;
};
