import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  serves: true,
  blocked: [] as string[],
  egress: vi.fn(),
  store: null as unknown,
  holders: [] as string[],
  alerts: vi.fn(async () => {}),
}));

vi.mock("next/server", () => ({ after: (run: () => unknown) => run() }));
vi.mock("@/server/wealth/alerts", () => ({
  deliverWealthAlerts: state.alerts,
}));

vi.mock("@/server/config/app-environment", () => ({
  getRequestConfigHealth: async () => ({}),
}));
vi.mock("@/modules/configuration/domain/config-health", () => ({
  servesWealthAccounts: () => state.serves,
}));
vi.mock("@/server/egress/get-trading-egress-fetch", () => ({
  getTradingEgressFetch: () => state.egress,
}));
vi.mock("@/server/persistence/trading/get-wealth-account-store", () => ({
  getWealthAccountStore: () => state.store,
}));
vi.mock("@/server/wealth/iol-connection", () => ({
  iolRightsBlockedBy: () => state.blocked,
  rightsBlockedBy: () => [],
}));
vi.mock("@/server/wealth/wealth-portfolio", () => ({
  readableHolders: async () => ({
    holderIds: state.holders,
    sheetsVia: null,
  }),
}));

import { createInMemoryWealthAccountStore } from "@/modules/wealth/infrastructure/in-memory-wealth-account-store";

import { syncWealth } from "./actions";

const HOLDER = "00000000-0000-4000-8000-00000000000a";
const ACCOUNTS = { retryBefore: null, issuers: false };
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  state.serves = true;
  state.blocked = [];
  state.holders = [HOLDER];
  state.store = createInMemoryWealthAccountStore([HOLDER]);
  state.egress.mockReset();
  state.alerts.mockClear();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("syncWealth", () => {
  it("does not leave when locked or without rights", async () => {
    state.serves = false;
    expect(await syncWealth(ACCOUNTS)).toEqual({
      state: "unavailable",
    });
    state.serves = true;
    state.blocked = ["rights"];
    expect(await syncWealth(ACCOUNTS)).toEqual({
      state: "unavailable",
    });
    expect(state.egress).not.toHaveBeenCalled();
  });

  it("refuses anything the browser should not name", async () => {
    for (const input of [
      null,
      {},
      { ...ACCOUNTS, retryBefore: "ayer" },
      { ...ACCOUNTS, holderId: HOLDER },
      { ...ACCOUNTS, url: "https://example.com" },
    ]) {
      expect(await syncWealth(input)).toEqual({ state: "invalid" });
    }
    expect(state.egress).not.toHaveBeenCalled();
  });

  it("asks nothing without a usable connection", async () => {
    state.holders = [];
    expect(await syncWealth(ACCOUNTS)).toMatchObject({
      state: "fresh",
    });
    expect(state.egress).not.toHaveBeenCalled();
    // Los avisos salen recién con todo al día.
    expect(state.alerts).toHaveBeenCalledTimes(1);
    // La vuelta de los emisores no los repite.
    await syncWealth({ ...ACCOUNTS, issuers: true });
    expect(state.alerts).toHaveBeenCalledTimes(1);
  });

  it("returns only the state of a step that failed", async () => {
    state.egress.mockRejectedValue(new Error("cuenta 123 token-secreto"));
    const result = await syncWealth(ACCOUNTS);
    expect(Object.keys(result).sort()).toEqual(["at", "state"]);
    expect(result.state).toBe("stepped");
    expect(state.alerts).not.toHaveBeenCalled();
  });

  it("logs a reference and never the message", async () => {
    state.store = {
      readState: async () => {
        throw new Error("postgresql://secreto");
      },
    };
    expect(await syncWealth(ACCOUNTS)).toMatchObject({
      state: "error",
    });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("secreto");
  });
});
