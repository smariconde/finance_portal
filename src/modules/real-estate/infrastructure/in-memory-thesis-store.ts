import type { ThesisStore } from "../application/thesis-store";
import {
  definitionOf,
  sameDefinition,
  type Thesis,
} from "../domain/real-estate-thesis";

/** Doble de prueba de `re_theses`; ninguna raíz de composición lo arma. */
export function createInMemoryThesisStore(options: {
  readonly newId: () => string;
}): ThesisStore & { readonly revisions: () => readonly Thesis[] } {
  const rows: Thesis[] = [];
  const latestOf = (thesisId: string) =>
    rows
      .filter((row) => row.thesisId === thesisId)
      .sort((a, b) => b.revision - a.revision)[0];
  return {
    revisions: () => [...rows],
    async listLatest() {
      const ids = [...new Set(rows.map((row) => row.thesisId))];
      return ids
        .map((id) => latestOf(id)!)
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, "es") ||
            a.thesisId.localeCompare(b.thesisId),
        );
    },
    async append(thesisId, definition, recordedAt) {
      if (thesisId === null) {
        const id = options.newId();
        rows.push({
          thesisId: id,
          revision: 1,
          recordedAt,
          ...definitionOf(definition),
        });
        return { result: "recorded", thesisId: id };
      }
      const latest = latestOf(thesisId);
      if (latest === undefined) return { result: "unknown_thesis" };
      if (sameDefinition(latest, definition))
        return { result: "unchanged", thesisId };
      rows.push({
        thesisId,
        revision: latest.revision + 1,
        recordedAt,
        ...definitionOf(definition),
      });
      return { result: "recorded", thesisId };
    },
  };
}
