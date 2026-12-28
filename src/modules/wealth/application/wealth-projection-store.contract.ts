import { describe, expect, it } from "vitest";

import {
  WEALTH_PROJECTION_VERSION,
  type WealthProjection,
} from "@/modules/wealth/domain/wealth-projection";

import type { WealthProjectionStore } from "./wealth-projection-store";

/** Contrato de la proyección, contra el doble en memoria y contra PostgreSQL. */
export const syntheticProjection = (
  overrides: Partial<WealthProjection> = {},
): WealthProjection => ({
  monthlyUsd: "100",
  years: "10",
  cases: {
    low: { equity: "2", bonds: "4", liquidity: "1" },
    mid: { equity: "6", bonds: "6", liquidity: "2" },
    high: { equity: "10", bonds: "8", liquidity: "3" },
  },
  dividendPercent: "1.5",
  inflationPercent: "2",
  purchaseCostPercent: "0.5",
  yearlyCostPercent: "0.1",
  goals: [{ kind: "monthly_income", amountUsd: "500", years: "15" }],
  ...overrides,
});

const at = (minute: number) =>
  `2026-12-28T15:${String(minute).padStart(2, "0")}:00.000Z`;

export function describeWealthProjectionStoreContract(
  label: string,
  create: () => WealthProjectionStore,
) {
  describe(`wealth projection store, ${label}`, () => {
    const save = (
      store: WealthProjectionStore,
      baseRevision: number | null,
      plan: WealthProjection,
      minute: number,
    ) =>
      store.save({
        baseRevision,
        plan,
        version: WEALTH_PROJECTION_VERSION,
        recordedAt: at(minute),
      });
    const other = syntheticProjection({ monthlyUsd: "250.5", goals: [] });

    it("reads back the last one saved", async () => {
      const store = create();
      expect(await store.readCurrent()).toBeNull();
      await save(store, null, syntheticProjection(), 1);
      expect(await save(store, 1, other, 2)).toEqual({
        state: "saved",
        revision: 2,
      });
      expect(await store.readCurrent()).toEqual({
        revision: 2,
        version: WEALTH_PROJECTION_VERSION,
        plan: other,
        recordedAt: at(2),
      });
    });

    it("writes nothing for the same numbers or over another save", async () => {
      const store = create();
      await save(store, null, syntheticProjection(), 1);
      expect(await save(store, 1, syntheticProjection(), 2)).toEqual({
        state: "unchanged",
        revision: 1,
      });
      expect(await save(store, null, other, 2)).toEqual({ state: "conflict" });
      expect(await save(store, 7, other, 2)).toEqual({ state: "conflict" });
      expect((await store.readCurrent())?.revision).toBe(1);
    });

    it("lets one of two simultaneous saves in", async () => {
      const store = create();
      await save(store, null, syntheticProjection(), 1);
      const results = await Promise.all([
        save(store, 1, other, 2),
        save(store, 1, syntheticProjection({ years: "20" }), 2),
      ]);
      expect(results.map(({ state }) => state).sort()).toEqual([
        "conflict",
        "saved",
      ]);
    });
  });
}
