import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  serves: true,
  store: null as unknown,
  route: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/config/app-environment", () => ({
  getRequestConfigHealth: async () => ({}),
}));
vi.mock("@/modules/configuration/domain/config-health", () => ({
  servesWealthAccounts: () => state.serves,
}));
vi.mock("@/server/persistence/trading/get-wealth-policy-store", () => ({
  getWealthPolicyStore: () => state.store,
}));
vi.mock("@/server/wealth/plan", () => ({ routeStored: state.route }));

import type { WealthPolicyStore } from "@/modules/wealth/application/wealth-policy-store";
import { createInMemoryWealthPolicyStore } from "@/modules/wealth/infrastructure/in-memory-wealth-policy-store";

import { routeNextContribution, savePolicy, undoPolicy } from "./actions";

const form = {
  classes: [
    {
      key: "global_equity",
      targetPercent: "100",
      bandPoints: "",
      instrument: "",
    },
  ],
  reserveUsd: "",
  minimumUsd: "",
  issuerCapPercent: "",
  sectorCapPercent: "",
  argentinaCapPercent: "",
  ladderYears: "",
};
const input = { baseRevision: null, reason: "Primera versión", form };
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  state.serves = true;
  state.store = createInMemoryWealthPolicyStore();
  state.route.mockReset();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const revisions = () => (state.store as WealthPolicyStore).listRevisions();

describe("plan actions", () => {
  it("does nothing when locked", async () => {
    state.serves = false;
    const contribution = { amount: "1", currency: "USD", source: "new" };
    expect(await savePolicy(input)).toEqual({ state: "unavailable" });
    expect(await undoPolicy({ revision: 1 })).toEqual({ state: "unavailable" });
    expect(await routeNextContribution(contribution)).toEqual({
      state: "unavailable",
    });
    expect(await revisions()).toEqual([]);
    expect(state.route).not.toHaveBeenCalled();
  });

  it("saves with a reason and undoes", async () => {
    expect(await savePolicy({ ...input, reason: " " })).toEqual({
      state: "invalid",
      field: "reason",
      code: "reason_required",
    });
    expect(await savePolicy(input)).toEqual({ state: "saved", revision: 1 });
    expect(
      await savePolicy({
        ...input,
        baseRevision: 1,
        form: { ...form, reserveUsd: "100" },
      }),
    ).toEqual({ state: "saved", revision: 2 });
    expect(await undoPolicy({ revision: 2 })).toEqual({
      state: "saved",
      revision: 3,
    });
    expect((await revisions())[0]!.policy.reserveUsd).toBeNull();
  });

  it("refuses fields the page does not have", async () => {
    expect(await savePolicy({ ...input, holderId: "a" })).toMatchObject({
      state: "invalid",
    });
    for (const bad of [
      { amount: "-1", currency: "USD", source: "new" },
      { amount: "1.500", currency: "USD", source: "new" },
      { amount: "1", currency: "EUR", source: "new" },
      { amount: "1", currency: "USD", source: "new", symbol: "SPY" },
    ]) {
      expect(await routeNextContribution(bad)).toEqual({ state: "invalid" });
    }
    expect(state.route).not.toHaveBeenCalled();
  });

  it("logs a reference and never a number of the plan", async () => {
    state.route.mockRejectedValue(new Error("987654 dólares"));
    expect(
      await routeNextContribution({
        amount: "987654",
        currency: "USD",
        source: "new",
      }),
    ).toMatchObject({ state: "error" });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("987654");
  });
});
