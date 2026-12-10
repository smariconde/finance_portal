import type { ThesisRevision, ThesisStore } from "../application/thesis-store";
import { OWNER_EDIT } from "../domain/change-provenance";
import { definitionOf, sameDefinition } from "../domain/real-estate-thesis";

/** Doble de prueba de `re_theses`; ninguna raíz de composición lo arma. */
export function createInMemoryThesisStore(options: {
  readonly newId: () => string;
  readonly seed?: readonly ThesisRevision[];
}): ThesisStore & { readonly revisions: () => readonly ThesisRevision[] } {
  const rows: ThesisRevision[] = [...(options.seed ?? [])];
  const latestOf = (thesisId: string) =>
    rows
      .filter((row) => row.thesisId === thesisId)
      .sort((a, b) => b.revision - a.revision)[0];
  return {
    revisions: () => [...rows],
    async listLatest() {
      const ids = [...new Set(rows.map((row) => row.thesisId))];
      return ids
        .map((id) => {
          const row = latestOf(id)!;
          return {
            thesisId: row.thesisId,
            revision: row.revision,
            recordedAt: row.recordedAt,
            ...definitionOf(row),
          };
        })
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, "es") ||
            a.thesisId.localeCompare(b.thesisId),
        );
    },
    async listRevisions(limit) {
      return [...rows]
        .sort(
          (a, b) =>
            b.recordedAt.localeCompare(a.recordedAt) || b.revision - a.revision,
        )
        .slice(0, limit);
    },
    async readRevision(thesisId, revision) {
      return (
        rows.find(
          (row) => row.thesisId === thesisId && row.revision === revision,
        ) ?? null
      );
    },
    async append(thesisId, definition, recordedAt, write = {}) {
      const provenance = write.provenance ?? OWNER_EDIT;
      if (thesisId === null) {
        if ((write.baseRevision ?? 0) !== 0) return { result: "conflict" };
        const id = options.newId();
        rows.push({
          thesisId: id,
          revision: 1,
          recordedAt,
          provenance,
          ...definitionOf(definition),
        });
        return { result: "recorded", thesisId: id, revision: 1 };
      }
      const latest = latestOf(thesisId);
      if (latest === undefined) return { result: "unknown_thesis" };
      if (
        write.baseRevision !== undefined &&
        latest.revision !== write.baseRevision
      )
        return { result: "conflict" };
      if (sameDefinition(latest, definition))
        return { result: "unchanged", thesisId, revision: latest.revision };
      rows.push({
        thesisId,
        revision: latest.revision + 1,
        recordedAt,
        provenance,
        ...definitionOf(definition),
      });
      return { result: "recorded", thesisId, revision: latest.revision + 1 };
    },
  };
}
