import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ serves: true, store: null as unknown }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/config/app-environment", () => ({
  getRequestConfigHealth: async () => ({}),
}));
vi.mock("@/modules/configuration/domain/config-health", () => ({
  servesWealthAccounts: () => state.serves,
}));
vi.mock("@/server/persistence/trading/get-wealth-projection-store", () => ({
  getWealthProjectionStore: () => state.store,
}));

import type { WealthProjectionStore } from "@/modules/wealth/application/wealth-projection-store";
import { syntheticProjection } from "@/modules/wealth/application/wealth-projection-store.contract";
import { createInMemoryWealthProjectionStore } from "@/modules/wealth/infrastructure/in-memory-wealth-projection-store";

import { saveProjection } from "./actions";

const input = { baseRevision: null, plan: syntheticProjection() };
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  state.serves = true;
  state.store = createInMemoryWealthProjectionStore();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const current = () => (state.store as WealthProjectionStore).readCurrent();

describe("saveProjection", () => {
  it("does nothing when locked", async () => {
    state.serves = false;
    expect(await saveProjection(input)).toEqual({ state: "unavailable" });
    expect(await current()).toBeNull();
  });

  it("saves over the revision that was read", async () => {
    expect(await saveProjection(input)).toEqual({
      state: "saved",
      revision: 1,
    });
    expect(await saveProjection(input)).toEqual({ state: "conflict" });
    expect(await saveProjection({ ...input, baseRevision: 1 })).toEqual({
      state: "unchanged",
      revision: 1,
    });
  });

  it("refuses what the page does not send", async () => {
    for (const wrong of [
      { ...input, holderId: "a" },
      { ...input, plan: { ...input.plan, years: "41" } },
      { ...input, plan: { ...input.plan, note: "x" } },
      null,
    ]) {
      expect(await saveProjection(wrong)).toEqual({ state: "invalid" });
    }
    expect(await current()).toBeNull();
  });

  it("logs a reference and never a number", async () => {
    state.store = {
      save: async () => {
        throw new Error("failed with 98765");
      },
    };
    const result = await saveProjection({
      ...input,
      plan: syntheticProjection({ monthlyUsd: "98765" }),
    });
    expect(result).toMatchObject({ state: "error" });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("98765");
  });
});
