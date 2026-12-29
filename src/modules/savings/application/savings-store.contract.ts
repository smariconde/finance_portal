import { beforeEach, describe, expect, it } from "vitest";

import type { SavingsMovement } from "../domain/savings-history";
import {
  syntheticMovement,
  syntheticSavingsReading,
} from "../infrastructure/synthetic-savings";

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

    const window = (
      from: string,
      to: string,
      rows: readonly SavingsMovement[],
      capturedAt = "2026-12-29T20:00:00.000Z",
    ) => ({
      accountKey,
      recordedAt,
      window: {
        part: "movements" as const,
        capturedAt,
        from,
        to,
        rows: [...rows],
      },
    });
    const day = (on: string, valueUsd: string, netUsd: string | null) => ({
      on,
      valueUsd,
      netUsd,
    });

    it("sin historia, todo vacío", async () => {
      expect(await store.readHistory()).toEqual({
        days: [],
        movements: [],
        coverage: null,
      });
    });

    it("un aporte conocido no se borra con una lectura que no lo sabe", async () => {
      const days = [
        day("2026-12-21", "100.5", "100"),
        day("2026-12-22", "90", "-10"),
      ];
      expect(await store.recordDays({ accountKey, days, recordedAt })).toBe(
        "recorded",
      );
      expect(await store.recordDays({ accountKey, days, recordedAt })).toBe(
        "unchanged",
      );
      const later = [
        day("2026-12-21", "101", null),
        day("2026-12-22", "90", null),
        day("2026-12-23", "95", "0"),
      ];
      expect(
        await store.recordDays({ accountKey, days: later, recordedAt }),
      ).toBe("recorded");
      expect((await store.readHistory()).days).toEqual([
        day("2026-12-21", "101", "100"),
        day("2026-12-22", "90", "-10"),
        day("2026-12-23", "95", "0"),
      ]);
    });

    it("dos ventanas superpuestas cuentan cada movimiento una vez", async () => {
      const early = syntheticMovement({ tradedOn: "2026-10-05" });
      const shared = syntheticMovement({ tradedOn: "2026-11-05" });
      const late = syntheticMovement({ tradedOn: "2026-12-05" });
      await store.recordMovements(
        // Dos compras idénticas del mismo día son dos.
        window("2026-11-01", "2026-12-29", [late, shared, shared]),
      );
      expect(
        await store.recordMovements(
          window("2026-10-01", "2026-11-30", [shared, shared, early]),
        ),
      ).toBe("recorded");
      const { movements, coverage } = await store.readHistory();
      expect(movements).toEqual([late, shared, shared, early]);
      expect(coverage).toEqual({
        from: "2026-10-01",
        to: "2026-12-29",
        readAt: "2026-12-29T20:00:00.000Z",
      });
      expect(
        await store.recordMovements(
          window("2026-10-01", "2026-11-30", [early, shared, shared]),
        ),
      ).toBe("unchanged");
    });

    it("lo que Balanz deja de informar se retira, y puede volver", async () => {
      const kept = syntheticMovement({ tradedOn: "2026-12-10" });
      const gone = syntheticMovement({ tradedOn: "2026-12-11" });
      await store.recordMovements(
        window("2026-12-01", "2026-12-29", [kept, gone]),
      );
      await store.recordMovements(window("2026-12-01", "2026-12-29", [kept]));
      expect((await store.readHistory()).movements).toEqual([kept]);
      await store.recordMovements(
        window("2026-12-01", "2026-12-29", [kept, gone]),
      );
      expect((await store.readHistory()).movements).toEqual([gone, kept]);
    });

    it("una respuesta que borraría casi todo no escribe nada", async () => {
      const rows = ["2026-12-01", "2026-12-02", "2026-12-03"].map((tradedOn) =>
        syntheticMovement({ tradedOn }),
      );
      await store.recordMovements(window("2026-12-01", "2026-12-29", rows));
      expect(
        await store.recordMovements(window("2026-12-01", "2026-12-29", [])),
      ).toBe("mass_change");
      expect((await store.readHistory()).movements).toHaveLength(3);
    });

    it("la historia tampoco mezcla dos cuentas, venga la que venga primero", async () => {
      await store.recordDays({
        accountKey,
        days: [day("2026-12-21", "1", "1")],
        recordedAt,
      });
      const other = "b".repeat(64);
      expect(
        await store.record({
          accountKey: other,
          reading: syntheticSavingsReading(),
          recordedAt,
        }),
      ).toBe("other_account");
      expect(
        await store.recordMovements({
          ...window("2026-12-01", "2026-12-29", [syntheticMovement()]),
          accountKey: other,
        }),
      ).toBe("other_account");
      expect((await store.readHistory()).movements).toEqual([]);
    });
  });
}
