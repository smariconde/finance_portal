import type {
  DealSettingsRevision,
  DealSettingsStore,
} from "../application/deal-settings-store";
import { OWNER_EDIT } from "../domain/change-provenance";
import { NO_SETTINGS, sameSettings } from "../domain/deal-settings";

/** Doble de prueba de `re_deal_settings`; ninguna raíz de composición lo arma. */
export function createInMemoryDealSettingsStore(
  seed: readonly DealSettingsRevision[] = [],
): DealSettingsStore & {
  readonly revisions: () => readonly DealSettingsRevision[];
} {
  const rows: DealSettingsRevision[] = [...seed].sort(
    (a, b) => a.revision - b.revision,
  );
  const newestFirst = () => [...rows].reverse();
  return {
    revisions: () => [...rows],
    readLatest: async () => rows.at(-1) ?? null,
    list: async (limit) => newestFirst().slice(0, limit),
    async append(baseRevision, settings, recordedAt, provenance = OWNER_EDIT) {
      const current = rows.at(-1) ?? null;
      if ((current?.revision ?? 0) !== baseRevision) return "conflict";
      if (sameSettings(current?.settings ?? NO_SETTINGS, settings))
        return "unchanged";
      rows.push({
        revision: baseRevision + 1,
        settings,
        recordedAt,
        provenance,
      });
      return "recorded";
    },
  };
}
