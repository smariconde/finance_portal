import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  serves: true,
  requestToken: vi.fn(),
  registerClient: vi.fn(),
  callbackUrl: "https://torii.example/callback" as string | null,
  setCookie: vi.fn(),
  store: null as unknown,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: state.setCookie }),
  headers: async () => new Headers({ host: "torii.example" }),
}));
vi.mock("@/server/config/app-environment", () => ({
  getRequestConfigHealth: async () => ({}),
}));
vi.mock("@/modules/configuration/domain/config-health", () => ({
  servesWealthAccounts: () => state.serves,
}));
vi.mock("@/server/persistence/trading/get-wealth-holder-store", () => ({
  getWealthHolderStore: () => state.store,
}));
vi.mock("@/server/wealth/iol-connection", () => ({
  getIolConnectionDependencies: () => ({
    store: state.store,
    tokenKey: Buffer.alloc(32, 1),
    accountHmacKey: Buffer.alloc(32, 2),
    requestToken: state.requestToken,
    registerClient: state.registerClient,
    rightsBlockedBy: () => [],
    now: () => new Date().toISOString(),
  }),
  iolCallbackUrl: () => state.callbackUrl,
}));

import type { WealthHolderStore } from "@/modules/wealth/application/wealth-holder-store";
import { createInMemoryWealthHolderStore } from "@/modules/wealth/infrastructure/in-memory-wealth-holder-store";

import {
  authorizeHolder,
  connectHolder,
  deleteHolder,
  disconnectHolder,
  revokeAssistant,
  saveHolder,
} from "./actions";

const PASSWORD = "synthetic-password-never-logged";
const USERNAME = "titular.sintetico";
const ACCESS = "synthetic-access-token";

let logged: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  state.serves = true;
  state.requestToken.mockReset();
  state.registerClient.mockReset();
  state.setCookie.mockReset();
  state.callbackUrl = "https://torii.example/callback";
  state.store = createInMemoryWealthHolderStore();
  logged = (["error", "warn", "log", "info"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  );
});
afterEach(() => vi.restoreAllMocks());

const store = () => state.store as WealthHolderStore;
async function added(name = "Titular A") {
  await saveHolder({ holderId: null, name, currency: "ARS" });
  return (await store().listHolders()).at(-1)!.holderId;
}
const login = (holderId: string) => ({
  holderId,
  username: USERNAME,
  password: PASSWORD,
});

describe("wealth holder actions", () => {
  it("answers unavailable and touches nothing when not configured", async () => {
    const holderId = await added();
    state.serves = false;
    for (const action of [
      () => saveHolder({ holderId: null, name: "B", currency: "ARS" }),
      () => connectHolder(login(holderId)),
      () => authorizeHolder({ holderId, assistantAllowed: true }),
      () => disconnectHolder({ holderId }),
      () => revokeAssistant({ holderId }),
      () => deleteHolder({ holderId }),
    ]) {
      expect(await action()).toEqual({ state: "unavailable" });
    }
    expect(state.requestToken).not.toHaveBeenCalled();
    expect(await store().listHolders()).toHaveLength(1);
  });

  it("takes a closed input", async () => {
    const holderId = await added();
    for (const input of [
      null,
      { ...login(holderId), url: "https://example.com" },
      { ...login("no-es-un-uuid") },
      { ...login(holderId), password: "" },
      { ...login(holderId), assistantAllowed: true },
    ]) {
      expect(await connectHolder(input)).toEqual({ state: "invalid" });
    }
    expect(await deleteHolder({ holderId, all: true })).toEqual({
      state: "invalid",
    });
    expect(state.requestToken).not.toHaveBeenCalled();
  });

  it("sends the holder to IOL and leaves the state in a private cookie", async () => {
    const holderId = await added();
    state.registerClient.mockResolvedValue({
      status: 201,
      body: new TextEncoder().encode(`{"client_id":"client-sintetico"}`),
    });
    const result = await authorizeHolder({ holderId, assistantAllowed: false });
    if (result.state !== "redirect") throw new Error(result.state);
    const url = new URL(result.url);
    expect(url.origin).toBe("https://mcp.invertironline.com");
    expect(state.setCookie).toHaveBeenCalledWith(
      "__Secure-iol-oauth-state",
      url.searchParams.get("state"),
      {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/configuracion/patrimonio/iol/callback",
        maxAge: 600,
      },
    );

    for (const input of [
      { holderId },
      { holderId, assistantAllowed: "on" },
      { holderId, assistantAllowed: true, callbackUrl: "https://evil.example" },
    ]) {
      expect(await authorizeHolder(input)).toEqual({ state: "invalid" });
    }
    state.callbackUrl = null;
    expect(await authorizeHolder({ holderId, assistantAllowed: true })).toEqual(
      {
        state: "unavailable",
      },
    );
    expect(state.registerClient).toHaveBeenCalledTimes(1);
  });

  it("never logs or returns the credentials, whatever fails", async () => {
    const holderId = await added();
    const quoting = new Error(`${USERNAME}:${PASSWORD} ${ACCESS}`);
    const outcomes: unknown[] = [];

    state.requestToken.mockRejectedValueOnce(quoting);
    outcomes.push(await connectHolder(login(holderId)));
    state.requestToken.mockResolvedValueOnce({
      status: 200,
      body: new TextEncoder().encode(
        JSON.stringify({
          data: {
            access_token: ACCESS,
            refresh_token: "synthetic-refresh-token",
            token_type: "bearer",
            expires_in: 900,
          },
        }),
      ),
    });
    vi.spyOn(store(), "saveLogin").mockRejectedValueOnce(quoting);
    outcomes.push(await connectHolder(login(holderId)));

    expect(outcomes).toEqual([
      { state: "failed", code: "unexpected" },
      { state: "error", reference: expect.stringMatching(/^[0-9a-f-]{36}$/u) },
    ]);
    const output = JSON.stringify([
      outcomes,
      ...logged.map((spy) => spy.mock.calls),
    ]);
    for (const secret of [PASSWORD, USERNAME, ACCESS]) {
      expect(output).not.toContain(secret);
    }
  });

  it("does not turn the assistant on without connecting", async () => {
    const holderId = await added();
    expect(await revokeAssistant({ holderId })).toEqual({ state: "not_found" });
    expect((await store().listHolders())[0]!.assistantAllowed).toBe(false);
  });

  it("deletes once", async () => {
    const holderId = await added();
    expect(await deleteHolder({ holderId })).toEqual({ state: "done" });
    expect(await deleteHolder({ holderId })).toEqual({ state: "not_found" });
  });
});
