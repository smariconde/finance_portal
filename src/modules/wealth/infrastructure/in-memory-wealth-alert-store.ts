import type { WealthAlertStore } from "@/modules/wealth/application/wealth-alert-delivery";

/** Doble de pruebas: ningún runtime lo construye. */
export function createInMemoryWealthAlertStore(): WealthAlertStore {
  const notified = new Set<string>();
  return {
    async claim(alerts) {
      const fresh = alerts
        .map(({ keyHash }) => keyHash)
        .filter((hash) => !notified.has(hash));
      for (const hash of fresh) notified.add(hash);
      return fresh;
    },
    async release(hashes) {
      for (const hash of hashes) notified.delete(hash);
    },
  };
}
