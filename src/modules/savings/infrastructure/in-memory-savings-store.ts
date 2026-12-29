import type { SavingsStore } from "../application/savings-store";
import type { SavingsPortfolioReading } from "../domain/savings-reading";

/** Doble de pruebas: ningún runtime lo construye. */
export function createInMemorySavingsStore(): SavingsStore {
  const days = new Map<string, SavingsPortfolioReading>();
  let owner: string | null = null;
  return {
    async record({ accountKey, reading }) {
      if (owner !== null && owner !== accountKey) return "other_account";
      const stored = days.get(reading.on)?.capturedAt ?? "";
      if (stored === reading.capturedAt) return "unchanged";
      if (stored > reading.capturedAt) return "older";
      owner = accountKey;
      days.set(reading.on, reading);
      return "recorded";
    },
    async latest() {
      return days.get([...days.keys()].sort().at(-1) ?? "") ?? null;
    },
  };
}
