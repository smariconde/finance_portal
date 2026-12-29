import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import type { SavingsStore } from "../application/savings-store";
import {
  mergeCoverage,
  mergeMovements,
  type StoredMovement,
} from "../domain/movement-merge";
import type { SavingsCoverage } from "../domain/savings-operations";
import type { SavingsPortfolioReading } from "../domain/savings-reading";
import type { SavingsDay } from "../domain/savings-returns";

/** Doble de pruebas: ningún runtime lo construye. */
export function createInMemorySavingsStore(): SavingsStore {
  const snapshots = new Map<string, SavingsPortfolioReading>();
  const days = new Map<string, SavingsDay>();
  const movements = new Map<string, StoredMovement>();
  let coverage: SavingsCoverage | null = null;
  let owner: string | null = null;
  const another = (key: string) => owner !== null && owner !== key;
  return {
    async record({ accountKey, reading }) {
      if (another(accountKey)) return "other_account";
      const stored = snapshots.get(reading.on)?.capturedAt ?? "";
      if (stored === reading.capturedAt) return "unchanged";
      if (stored > reading.capturedAt) return "older";
      owner = accountKey;
      snapshots.set(reading.on, reading);
      return "recorded";
    },
    async latest() {
      return snapshots.get([...snapshots.keys()].sort().at(-1) ?? "") ?? null;
    },
    async recordDays({ accountKey, days: read }) {
      if (another(accountKey)) return "other_account";
      owner = accountKey;
      let changed = false;
      for (const day of read) {
        const stored = days.get(day.on);
        const next = { ...day, netUsd: day.netUsd ?? stored?.netUsd ?? null };
        if (stored?.valueUsd === next.valueUsd && stored.netUsd === next.netUsd)
          continue;
        days.set(day.on, next);
        changed = true;
      }
      return changed ? "recorded" : "unchanged";
    },
    async recordMovements({ accountKey, window }) {
      if (another(accountKey)) return "other_account";
      const merge = mergeMovements([...movements.values()], window);
      if (!merge.ok) return "mass_change";
      owner = accountKey;
      for (const row of merge.add)
        movements.set(row.key, { ...row, withdrawn: false });
      for (const key of merge.withdraw)
        movements.set(key, { ...movements.get(key)!, withdrawn: true });
      coverage = {
        ...mergeCoverage(coverage, window, (day) => subtractDays(day, -1)),
        readAt:
          coverage !== null && coverage.readAt > window.capturedAt
            ? coverage.readAt
            : window.capturedAt,
      };
      return merge.add.length + merge.withdraw.length > 0
        ? "recorded"
        : "unchanged";
    },
    async readHistory() {
      return {
        days: [...days.values()].sort((a, b) => a.on.localeCompare(b.on)),
        movements: [...movements.values()]
          .filter(({ withdrawn }) => !withdrawn)
          .map(({ movement }) => movement)
          .sort((a, b) => b.tradedOn.localeCompare(a.tradedOn)),
        coverage,
      };
    },
  };
}
