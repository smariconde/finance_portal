import { beforeEach, describe, expect, it } from "vitest";

import { syntheticSavingsReading } from "../infrastructure/synthetic-savings";

import type { SavingsStore } from "./savings-store";

/** El mismo contrato para el doble en memoria y para PostgreSQL. */
export function describeSavingsStoreContract(
  label: string,
  create: () => SavingsStore | Promise<SavingsStore>,
): void {
  describe(`savings store (${label})`, () => {
    const accountKey = "a".repeat(64);
    const recordedAt = "2026-12-29T20:00:05.000Z";
    let store: SavingsStore;
    beforeEach(async () => {
      store = await create();
    });

    it("sin lecturas no hay cartera", async () => {
      expect(await store.latest()).toBeNull();
    });

    it("recibir lo mismo dos veces no cambia nada", async () => {
      const reading = syntheticSavingsReading();
      const input = { accountKey, reading, recordedAt };
      expect(await store.record(input)).toBe("recorded");
      expect(await store.record(input)).toBe("unchanged");
      expect(await store.latest()).toEqual(reading);
    });

    it("en el día queda la más nueva y una más vieja no la pisa", async () => {
      const first = syntheticSavingsReading();
      const later = syntheticSavingsReading({
        capturedAt: "2026-12-29T21:00:00.000Z",
        totalArs: "1",
      });
      await store.record({ accountKey, reading: later, recordedAt });
      expect(
        await store.record({ accountKey, reading: first, recordedAt }),
      ).toBe("older");
      expect(await store.latest()).toEqual(later);
      const next = syntheticSavingsReading({
        capturedAt: "2026-12-29T22:00:00.000Z",
      });
      expect(
        await store.record({ accountKey, reading: next, recordedAt }),
      ).toBe("recorded");
      expect(await store.latest()).toEqual(next);
    });

    it("lee el último día aunque llegue antes que uno anterior", async () => {
      const today = syntheticSavingsReading();
      const yesterday = syntheticSavingsReading({
        on: "2026-12-28",
        capturedAt: "2026-12-28T20:00:00.000Z",
      });
      await store.record({ accountKey, reading: today, recordedAt });
      expect(
        await store.record({ accountKey, reading: yesterday, recordedAt }),
      ).toBe("recorded");
      expect(await store.latest()).toEqual(today);
    });

    it("otra cuenta no escribe nada", async () => {
      const reading = syntheticSavingsReading();
      await store.record({ accountKey, reading, recordedAt });
      const other = syntheticSavingsReading({
        on: "2026-12-30",
        capturedAt: "2026-12-30T20:00:00.000Z",
      });
      expect(
        await store.record({
          accountKey: "b".repeat(64),
          reading: other,
          recordedAt,
        }),
      ).toBe("other_account");
      expect(await store.latest()).toEqual(reading);
    });
  });
}
