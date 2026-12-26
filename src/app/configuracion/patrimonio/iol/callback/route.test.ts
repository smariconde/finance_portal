import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  serves: true,
  complete: vi.fn(),
  setCookie: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: "cookie-state" }),
    set: state.setCookie,
  }),
}));
vi.mock("@/server/config/app-environment", () => ({
  getRequestConfigHealth: async () => ({}),
}));
vi.mock("@/modules/configuration/domain/config-health", () => ({
  servesWealthAccounts: () => state.serves,
}));
vi.mock("@/modules/wealth/application/iol-connection-service", () => ({
  completeIolAuthorization: state.complete,
}));
vi.mock("@/server/wealth/iol-connection", () => ({
  getIolConnectionDependencies: () => ({}),
  iolCallbackUrl: (host: string | null) =>
    host === "torii.example" ? "https://torii.example/callback" : null,
}));

import { GET } from "./route";

const CODE = "synthetic-authorization-code";
const call = (host = "torii.example") =>
  GET(
    new Request(`https://${host}/x?code=${CODE}&state=synthetic-state`, {
      headers: { host },
    }),
  );
let logged: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  state.serves = true;
  state.complete.mockReset().mockResolvedValue("connected");
  state.setCookie.mockReset();
  logged = (["error", "info"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  );
});
afterEach(() => vi.restoreAllMocks());

describe("IOL callback", () => {
  it("returns to the holders with an outcome and spends the cookie", async () => {
    const response = await call();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "/configuracion/patrimonio?iol=connected",
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(state.complete).toHaveBeenCalledWith(
      {},
      {
        code: CODE,
        error: null,
        state: "synthetic-state",
        cookieState: "cookie-state",
        callbackUrl: "https://torii.example/callback",
      },
    );
    expect(state.setCookie).toHaveBeenCalledWith(
      "__Secure-iol-oauth-state",
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it("does nothing when locked or on a host that is not its own", async () => {
    expect((await call("evil.example")).headers.get("location")).toMatch(
      /^\/configuracion\/patrimonio\?iol=unavailable&ref=/u,
    );
    state.serves = false;
    expect((await call()).headers.get("location")).toContain("unavailable");
    expect(state.complete).not.toHaveBeenCalled();
  });

  it("never repeats or logs the code when it fails", async () => {
    state.complete.mockRejectedValue(new Error(`secret ${CODE}`));
    const response = await call();
    expect(response.headers.get("location")).toMatch(/iol=error&ref=/u);
    const output = JSON.stringify([
      response.headers.get("location"),
      ...logged.map((spy) => spy.mock.calls),
    ]);
    expect(output).not.toContain(CODE);
    expect(output).not.toContain("synthetic-state");
  });
});
