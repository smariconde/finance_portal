import { describe, expect, it } from "vitest";

import type { WealthAlertStore } from "./wealth-alert-delivery";

const NOW = "2026-12-28T15:00:00.000Z";
const first = { keyHash: "a".repeat(64), kind: "connection" } as const;
const second = { keyHash: "b".repeat(64), kind: "late_payment" } as const;

/** Contrato de lo ya avisado, contra el doble en memoria y contra PostgreSQL. */
export function describeWealthAlertStoreContract(
  label: string,
  create: () => WealthAlertStore,
) {
  describe(`wealth alert store, ${label}`, () => {
    it("toma cada hecho una sola vez", async () => {
      const store = create();
      expect(await store.claim([first], NOW)).toEqual([first.keyHash]);
      expect(await store.claim([first, second], NOW)).toEqual([second.keyHash]);
      expect(await store.claim([first, second], NOW)).toEqual([]);
    });

    it("dos procesos a la vez no toman el mismo", async () => {
      const store = create();
      const taken = await Promise.all([
        store.claim([first], NOW),
        store.claim([first], NOW),
      ]);
      expect(taken.flat()).toEqual([first.keyHash]);
    });

    it("lo que no salió se puede volver a tomar", async () => {
      const store = create();
      await store.claim([first, second], NOW);
      await store.release([first.keyHash]);
      expect(await store.claim([first, second], NOW)).toEqual([first.keyHash]);
    });
  });
}
