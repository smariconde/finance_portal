import { describe, expect, it } from "vitest";

import type { WealthPolicy } from "@/modules/wealth/domain/wealth-policy";

import type { WealthPolicyStore } from "./wealth-policy-store";

/** Contrato de la política, contra el doble en memoria y contra PostgreSQL. */
export const syntheticPolicy = (
  overrides: Partial<WealthPolicy> = {},
): WealthPolicy => ({
  classes: [
    {
      key: "global_equity",
      targetPercent: "50",
      bandPoints: "5",
      instrument: "SPY",
    },
    {
      key: "corporate_bond",
      targetPercent: "40",
      bandPoints: null,
      instrument: null,
    },
    {
      key: "liquidity",
      targetPercent: "10",
      bandPoints: null,
      instrument: null,
    },
  ],
  reserveUsd: null,
  minimumUsd: null,
  issuerCapPercent: null,
  sectorCapPercent: null,
  argentinaCapPercent: null,
  ladderYears: [],
  ...overrides,
});

const at = (minute: number) =>
  `2026-12-26T15:${String(minute).padStart(2, "0")}:00.000Z`;

export function describeWealthPolicyStoreContract(
  label: string,
  create: () => WealthPolicyStore,
) {
  describe(`wealth policy store, ${label}`, () => {
    const first = syntheticPolicy();
    const second = syntheticPolicy({ reserveUsd: "1000.5" });
    const save = (
      store: WealthPolicyStore,
      baseRevision: number | null,
      policy: WealthPolicy,
      minute: number,
    ) =>
      store.save({
        baseRevision,
        policy,
        version: "wealth-policy-1.0.0",
        reason: `motivo ${minute}`,
        recordedAt: at(minute),
      });
    const undo = (store: WealthPolicyStore, revision: number, minute: number) =>
      store.undo({
        revision,
        version: "wealth-policy-1.0.0",
        recordedAt: at(minute),
      });

    it("keeps every revision with its reason, the current one first", async () => {
      const store = create();
      expect(await store.listRevisions()).toEqual([]);
      expect(await save(store, null, first, 1)).toEqual({
        state: "saved",
        revision: 1,
      });
      expect(await save(store, 1, second, 2)).toEqual({
        state: "saved",
        revision: 2,
      });
      expect(await store.listRevisions()).toEqual([
        {
          revision: 2,
          version: "wealth-policy-1.0.0",
          policy: second,
          reason: "motivo 2",
          undoes: null,
          recordedAt: at(2),
        },
        {
          revision: 1,
          version: "wealth-policy-1.0.0",
          policy: first,
          reason: "motivo 1",
          undoes: null,
          recordedAt: at(1),
        },
      ]);
    });

    it("writes nothing for the same policy or over someone else's", async () => {
      const store = create();
      await save(store, null, first, 1);
      expect(await save(store, 1, syntheticPolicy(), 2)).toEqual({
        state: "unchanged",
        revision: 1,
      });
      expect(await save(store, null, second, 2)).toEqual({ state: "conflict" });
      expect(await save(store, 7, second, 2)).toEqual({ state: "conflict" });
      expect(await store.listRevisions()).toHaveLength(1);
    });

    it("lets one of two simultaneous saves in", async () => {
      const store = create();
      await save(store, null, first, 1);
      const results = await Promise.all([
        save(store, 1, second, 2),
        save(store, 1, syntheticPolicy({ minimumUsd: "50" }), 2),
      ]);
      expect(results.map(({ state }) => state).sort()).toEqual([
        "conflict",
        "saved",
      ]);
    });

    it("undoes the current revision with another one", async () => {
      const store = create();
      await save(store, null, first, 1);
      await save(store, 1, second, 2);
      expect(await undo(store, 1, 3)).toEqual({ state: "conflict" });
      expect(await undo(store, 2, 3)).toEqual({ state: "saved", revision: 3 });
      const [current] = await store.listRevisions();
      expect(current).toMatchObject({ policy: first, undoes: 2 });
    });

    it("does not undo the first one", async () => {
      const store = create();
      expect(await undo(store, 1, 1)).toEqual({ state: "conflict" });
      await save(store, null, first, 1);
      expect(await undo(store, 1, 2)).toEqual({ state: "conflict" });
    });
  });
}
