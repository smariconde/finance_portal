import type { NotebookStore } from "../application/notebook-store";
import type { Note, NoteDraft } from "../domain/assistant-notebook";

/** Doble de prueba del cuaderno; también el del portal sintético. */
export function createInMemoryNotebookStore(
  seed: readonly (NoteDraft & { readonly writtenAt: string })[] = [],
): NotebookStore & { readonly writes: () => number } {
  const notes: Note[] = seed.map((draft, index) => ({
    ...draft,
    number: index + 1,
    archived: false,
  }));
  let writes = 0;
  return {
    writes: () => writes,
    list: async () =>
      [...notes]
        .sort((a, b) => b.number - a.number)
        .map((note) => ({ ...note })),
    append: async (draft, writtenAt) => {
      writes += 1;
      const note: Note = {
        ...draft,
        number: notes.length + 1,
        writtenAt,
        archived: false,
      };
      notes.push(note);
      return { ...note };
    },
    setArchived: async (number, archived) => {
      const index = notes.findIndex((note) => note.number === number);
      if (index < 0) return "not_found";
      if (notes[index]!.archived === archived) return "unchanged";
      writes += 1;
      notes[index] = { ...notes[index]!, archived };
      return "recorded";
    },
  };
}
