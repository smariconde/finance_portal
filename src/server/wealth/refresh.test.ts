import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  blocked: [] as string[],
  holders: [] as string[],
  step: vi.fn(),
}));

vi.mock("@/server/egress/get-trading-egress-fetch", () => ({
  getTradingEgressFetch: () => vi.fn(),
}));
vi.mock("@/server/persistence/trading/get-wealth-account-store", () => ({
  getWealthAccountStore: () => ({}),
}));
vi.mock("./iol-connection", () => ({
  iolRightsBlockedBy: () => state.blocked,
  rightsBlockedBy: () => [],
}));
vi.mock("./wealth-portfolio", () => ({
  readableHolders: async () => ({ holderIds: state.holders, sheetsVia: null }),
}));
vi.mock("@/modules/wealth/application/wealth-sync-service", () => ({
  stepWealthSync: state.step,
}));

import { refreshForAssistant } from "./refresh";

const stepped = (
  outcome: string,
  part = "account",
  code: string | null = null,
) => ({
  state: "stepped",
  part,
  outcome,
  code,
});

beforeEach(() => {
  vi.useFakeTimers();
  state.blocked = [];
  state.holders = ["a"];
  state.step.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("refresh_accounts", () => {
  it("da pasos hasta que no falta nada y nombra lo que falló, sin reintentarlo", async () => {
    state.step
      .mockResolvedValueOnce(stepped("succeeded"))
      .mockResolvedValueOnce(stepped("failed", "history", "http_400"))
      .mockResolvedValue({ state: "fresh" });
    expect(await refreshForAssistant()).toEqual({
      state: "up_to_date",
      read: 1,
      failures: [{ part: "history", code: "http_400" }],
    });
    for (const [, options] of state.step.mock.calls)
      expect(options).toMatchObject({ retryBefore: null, readsIssuers: false });
  });

  it("corta a los 35 segundos y dice que falta", async () => {
    state.step.mockImplementation(async () => {
      vi.advanceTimersByTime(10_000);
      return stepped("succeeded");
    });
    expect(await refreshForAssistant()).toEqual({
      state: "in_progress",
      read: 4,
      failures: [],
    });
  });

  it("si otra lectura está en curso no espera", async () => {
    state.step.mockResolvedValue({ state: "busy" });
    expect((await refreshForAssistant()).state).toBe("busy");
    expect(state.step).toHaveBeenCalledTimes(1);
  });

  it("sin conexión o sin derechos no pide nada", async () => {
    state.holders = [];
    expect((await refreshForAssistant()).state).toBe("no_connection");
    state.holders = ["a"];
    state.blocked = ["rights"];
    expect((await refreshForAssistant()).state).toBe("no_connection");
    expect(state.step).not.toHaveBeenCalled();
  });
});
