import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { createInMemoryWealthHolderStore } from "@/modules/wealth/infrastructure/in-memory-wealth-holder-store";

import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import { syntheticMcpBodies } from "@/modules/wealth/infrastructure/synthetic-iol-account";
import { parseMcpHistory } from "@/modules/wealth/domain/iol-mcp";

import {
  completeIolAuthorization,
  connectIolHolder,
  disconnectIolHolder,
  provideIolAccessToken,
  revokeHolderAssistant,
  startIolAuthorization,
  type IolConnectionDependencies,
} from "./iol-connection-service";

const T0 = "2026-12-23T15:00:00.000Z";
const LATER = "2026-12-23T15:20:00.000Z";
const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const PASSWORD = "synthetic-password-never-stored";
const USERNAME = "titular.sintetico";

type Reply = { status: number; body: Uint8Array };
const encode = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));
const grant = (n: string | number): Reply => ({
  status: 200,
  body: encode({
    meta: { trace_id: "x" },
    data: {
      access_token: `access-token-${n}`,
      refresh_token: `refresh-token-${n}`,
      expires_in: 900,
      expires_at: T0,
      token_type: "bearer",
    },
    error: null,
  }),
});
const refused = (status: number, code: unknown = "INVALID_CREDENTIALS") => ({
  status,
  body: encode({
    data: null,
    error: { message: `no ${USERNAME}`, code },
  }),
});

async function setup() {
  const store = createInMemoryWealthHolderStore();
  let now = T0;
  let ids = 0;
  const requestToken =
    vi.fn<(door: IolDoor, body: Uint8Array) => Promise<Reply>>();
  const registerClient = vi.fn<(body: Uint8Array) => Promise<Reply>>();
  const callWithToken =
    vi.fn<(token: string, body: Uint8Array) => Promise<Reply>>();
  const readLastDay = vi.fn(async (): Promise<IolAccountDay | null> => null);
  const dependencies: IolConnectionDependencies = {
    store,
    tokenKey: Buffer.alloc(32, 5),
    accountHmacKey: Buffer.alloc(32, 6),
    requestToken,
    registerClient,
    callWithToken,
    readLastDay,
    rightsBlockedBy: () => [],
    now: () => now,
    newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
    sleep: async () => {},
  };
  for (const [holderId, name] of [
    [A, "Titular A"],
    [B, "Titular B"],
  ] as const) {
    await store.createHolder({ holderId, name, currency: "ARS", now: T0 });
  }
  return {
    store,
    requestToken,
    registerClient,
    callWithToken,
    readLastDay,
    dependencies,
    setNow: (value: string) => {
      now = value;
    },
    connect: (holderId = A, username = USERNAME) =>
      connectIolHolder(dependencies, {
        holderId,
        username,
        password: PASSWORD,
      }),
    sent: (call: number) =>
      JSON.parse(new TextDecoder().decode(requestToken.mock.calls[call]![1])),
    everythingStored: async () =>
      Buffer.concat([
        Buffer.from(
          JSON.stringify([
            await store.listHolders(),
            await store.listEvents(A, 50),
            await store.listEvents(B, 50),
          ]),
        ),
        ...(
          await Promise.all([
            store.readConnection(A, "api"),
            store.readConnection(B, "api"),
          ])
        ).flatMap((row) =>
          row === null ? [] : [row.accessEnvelope, row.refreshEnvelope],
        ),
      ]).toString("latin1"),
  };
}

describe("connectIolHolder", () => {
  it("trades the password for sealed tokens and keeps no credential", async () => {
    const harness = await setup();
    harness.requestToken.mockResolvedValueOnce(grant(1));

    expect(await harness.connect()).toEqual({ state: "connected" });
    expect(harness.sent(0)).toEqual({
      grant_type: "password",
      username: USERNAME,
      password: PASSWORD,
    });
    const stored = await harness.everythingStored();
    for (const secret of [PASSWORD, USERNAME, "access-token", "refresh-token"])
      expect(stored).not.toContain(secret);
    expect((await harness.store.listHolders())[0]).toMatchObject({
      assistantAllowed: false,
      accountBound: false,
      connections: {
        mcp: null,
        api: { authorizedAt: T0, refreshExpiresAt: LATER, rejectedAt: null },
      },
    });
  });

  it.each([
    [refused(401), { state: "rejected", code: "http_401:invalid_credentials" }],
    // Un código que no parece código se descarta: podría citar algo.
    [refused(401, `user ${USERNAME}`), { state: "rejected", code: "http_401" }],
    [refused(503), { state: "failed", code: "http_503:invalid_credentials" }],
    [
      { status: 200, body: encode({ data: {} }) },
      { state: "failed", code: "token_unexpected_shape" },
    ],
    [
      { status: 403, body: new TextEncoder().encode("<html>") },
      { state: "failed", code: "http_403" },
    ],
  ])("names a failed login without quoting it (%#)", async (reply, outcome) => {
    const harness = await setup();
    harness.requestToken.mockResolvedValueOnce(reply);

    expect(await harness.connect()).toEqual(outcome);
    expect(await harness.store.readConnection(A, "api")).toBeNull();
    expect(await harness.everythingStored()).not.toContain(USERNAME);
  });

  it("does not send a password for another holder's account or a different one", async () => {
    const harness = await setup();
    harness.requestToken.mockResolvedValueOnce(grant(1));
    await harness.connect(A);

    expect(await harness.connect(B, ` ${USERNAME.toUpperCase()} `)).toEqual({
      state: "account_taken",
    });
    expect(await harness.connect(A, "otro.usuario")).toEqual({
      state: "account_mismatch",
    });
    expect(
      await harness.connect("cccccccc-0000-4000-8000-000000000003"),
    ).toEqual({ state: "not_found" });
    expect(harness.requestToken).toHaveBeenCalledTimes(1);
  });

  it("sends nothing while the rights are pending", async () => {
    const harness = await setup();
    expect(
      await connectIolHolder(
        { ...harness.dependencies, rightsBlockedBy: () => ["pending"] },
        {
          holderId: A,
          username: USERNAME,
          password: PASSWORD,
        },
      ),
    ).toEqual({ state: "rights_blocked" });
    expect(harness.requestToken).not.toHaveBeenCalled();
  });
});

describe("provideIolAccessToken", () => {
  async function connected() {
    const harness = await setup();
    harness.requestToken
      .mockResolvedValueOnce(grant("a"))
      .mockResolvedValueOnce(grant("b"));
    await harness.connect(A);
    await harness.connect(B, "otra.cuenta");
    harness.requestToken.mockClear();
    return harness;
  }
  const provide = (
    harness: Awaited<ReturnType<typeof connected>>,
    holderId: string,
  ) => provideIolAccessToken(harness.dependencies, { door: "api", holderId });

  it("gives each holder their own token and nobody a default", async () => {
    const harness = await connected();
    expect(await provide(harness, A)).toBe("access-token-a");
    expect(await provide(harness, B)).toBe("access-token-b");
    expect(
      await provide(harness, "cccccccc-0000-4000-8000-000000000003"),
    ).toBeUndefined();
    expect(harness.requestToken).not.toHaveBeenCalled();
  });

  it("does not open one holder's envelope copied into the other's row", async () => {
    const harness = await connected();
    const a = (await harness.store.readConnection(A, "api"))!;
    const b = (await harness.store.readConnection(B, "api"))!;
    await harness.store.completeRefresh(B, "api", b.tokenVersion, {
      ...b,
      accessEnvelope: a.accessEnvelope,
    });

    expect(await provide(harness, B)).toBeUndefined();
    expect((await harness.store.readConnection(B, "api"))!.rejectedAt).toBe(T0);
    expect(await provide(harness, A)).toBe("access-token-a");
  });

  it("renews with the rotated refresh token and extends the expiry", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockResolvedValueOnce(grant("a2"));

    expect(await provide(harness, A)).toBe("access-token-a2");
    expect(harness.sent(0)).toEqual({
      grant_type: "refresh_token",
      refresh_token: "refresh-token-a",
    });
    harness.setNow("2026-12-23T15:40:00.000Z");
    harness.requestToken.mockResolvedValueOnce(grant("a3"));
    expect(await provide(harness, A)).toBe("access-token-a3");
    expect(harness.sent(1).refresh_token).toBe("refresh-token-a2");
    expect(await harness.store.readConnection(A, "api")).toMatchObject({
      authorizedAt: T0,
      refreshExpiresAt: "2026-12-23T16:00:00.000Z",
    });
  });

  it("renews once for concurrent requests", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockResolvedValueOnce(grant("a2"));

    expect(
      await Promise.all([provide(harness, A), provide(harness, A)]),
    ).toEqual(["access-token-a2", "access-token-a2"]);
    expect(harness.requestToken).toHaveBeenCalledTimes(1);
  });

  it("stops asking once IOL rejects the token", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockResolvedValue(refused(401, "INVALID_TOKEN"));

    expect(await provide(harness, A)).toBeUndefined();
    expect(await provide(harness, A)).toBeUndefined();
    expect(harness.requestToken).toHaveBeenCalledTimes(1);
    expect((await harness.store.listEvents(A, 1))[0]).toMatchObject({
      kind: "refresh_failed",
      code: "http_401:invalid_token",
    });
  });

  it("keeps the session through a passing failure", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken
      .mockRejectedValueOnce(
        Object.assign(new Error("x"), { code: "deadline_exceeded" }),
      )
      .mockResolvedValueOnce(refused(503))
      .mockResolvedValueOnce(grant("a2"));

    expect(await provide(harness, A)).toBeUndefined();
    expect(await provide(harness, A)).toBeUndefined();
    expect(await provide(harness, A)).toBe("access-token-a2");
  });

  it("uses what another renewal wrote when its own token was already rotated", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockImplementationOnce(async () => {
      harness.requestToken.mockResolvedValueOnce(grant("a2"));
      // El reclamo venció y otro renovó mientras este pedido viajaba.
      harness.setNow("2026-12-23T15:21:00.000Z");
      expect(await provide(harness, A)).toBe("access-token-a2");
      return refused(401);
    });

    expect(await provide(harness, A)).toBe("access-token-a2");
    expect(
      (await harness.store.readConnection(A, "api"))!.rejectedAt,
    ).toBeNull();
  });

  it("retries the write once, because the old refresh token is already gone", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockResolvedValueOnce(grant("a2"));
    vi.spyOn(harness.store, "completeRefresh").mockRejectedValueOnce(
      new Error("connection reset"),
    );

    expect(await provide(harness, A)).toBe("access-token-a2");
  });

  it("gives nothing if the holder was deleted during the renewal", async () => {
    const harness = await connected();
    harness.setNow(LATER);
    harness.requestToken.mockImplementationOnce(async () => {
      await harness.store.deleteHolder(A, { deletionId: "d", now: LATER });
      return grant("a2");
    });

    expect(await provide(harness, A)).toBeUndefined();
    expect(await harness.store.readConnection(A, "api")).toBeNull();
  });
});

describe("disconnect and assistant", () => {
  it("records each once and leaves the other holder alone", async () => {
    const harness = await setup();
    harness.requestToken
      .mockResolvedValueOnce(grant("a"))
      .mockResolvedValueOnce(grant("b"));
    await harness.connect(A);
    await harness.connect(B, "otra.cuenta");

    expect(await revokeHolderAssistant(harness.dependencies, A)).toBe(false);
    expect(await disconnectIolHolder(harness.dependencies, A)).toBe(true);
    expect(await disconnectIolHolder(harness.dependencies, A)).toBe(false);

    expect(
      (await harness.store.listEvents(A, 10)).map((row) => row.kind),
    ).toEqual(["disconnected", "connected"]);
    const [, b] = await harness.store.listHolders();
    expect(b!.connections.api).not.toBeNull();
  });
});

describe("authorizing on IOL's page", () => {
  const CALLBACK =
    "https://torii.example/configuracion/patrimonio/iol/callback";
  const mcpGrant = (n: string): Reply => ({
    status: 200,
    body: encode({
      access_token: `mcp-access-${n}`,
      refresh_token: `mcp-refresh-${n}`,
      expires_in: 900,
      token_type: "Bearer",
      scope: "offline_access",
    }),
  });
  const reply = (body: Uint8Array): Reply => ({ status: 200, body });
  const day = (date: string, ars = "1000.10") =>
    syntheticMcpBodies.day(date, { ars });

  async function started(assistantAllowed = true) {
    const harness = await setup();
    harness.registerClient.mockResolvedValue({
      status: 201,
      body: encode({ client_id: "client-sintetico" }),
    });
    harness.requestToken.mockResolvedValueOnce(mcpGrant("1"));
    let days = [day("2026-12-22")];
    let mode = "read_only";
    harness.callWithToken.mockImplementation(async (token, body) => {
      expect(token).toBe("mcp-access-1");
      const { params } = JSON.parse(new TextDecoder().decode(body));
      return reply(
        params.name === "get_access_mode"
          ? syntheticMcpBodies.mode(mode)
          : syntheticMcpBodies.history(days),
      );
    });
    const start = async (holderId = A) => {
      const result = await startIolAuthorization(harness.dependencies, {
        holderId,
        assistantAllowed,
        callbackUrl: CALLBACK,
      });
      if (result.state !== "redirect") throw new Error(result.state);
      return result;
    };
    const complete = (
      state: string,
      overrides: Partial<Parameters<typeof completeIolAuthorization>[1]> = {},
    ) =>
      completeIolAuthorization(harness.dependencies, {
        code: "synthetic-code",
        error: null,
        state,
        cookieState: state,
        callbackUrl: CALLBACK,
        ...overrides,
      });
    return {
      ...harness,
      start,
      complete,
      setDays: (value: string[]) => (days = value),
      setMode: (value: string) => (mode = value),
    };
  }

  it("connects with PKCE and keeps only sealed tokens", async () => {
    const harness = await started();
    const { authorizeUrl, oauthState } = await harness.start();
    const url = new URL(authorizeUrl);
    expect(url.origin + url.pathname).toBe(
      "https://mcp.invertironline.com/authorize",
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client-sintetico",
      redirect_uri: CALLBACK,
      code_challenge_method: "S256",
      state: oauthState,
    });

    expect(await harness.complete(oauthState)).toBe("connected");
    const [door, body] = harness.requestToken.mock.calls[0]!;
    expect(door).toBe("mcp");
    const form = new URLSearchParams(new TextDecoder().decode(body));
    expect(
      createHash("sha256")
        .update(form.get("code_verifier")!)
        .digest("base64url"),
    ).toBe(url.searchParams.get("code_challenge"));

    expect((await harness.store.listHolders())[0]).toMatchObject({
      assistantAllowed: true,
      accountBound: true,
      connections: { mcp: { refreshExpiresAt: null }, api: null },
    });
    const row = (await harness.store.readConnection(A, "mcp"))!;
    expect(
      Buffer.concat([row.accessEnvelope, row.refreshEnvelope]).toString(
        "latin1",
      ),
    ).not.toMatch(/mcp-(?:access|refresh)/u);
    // Una sola vez.
    expect(await harness.complete(oauthState)).toBe("state_invalid");
  });

  it("renews with its own client and rotated token", async () => {
    const harness = await started();
    await harness.complete((await harness.start()).oauthState);
    harness.setNow("2026-12-24T03:00:00.000Z");
    harness.requestToken.mockResolvedValueOnce(mcpGrant("2"));
    expect(
      await provideIolAccessToken(harness.dependencies, {
        door: "mcp",
        holderId: A,
      }),
    ).toBe("mcp-access-2");
    const [, body] = harness.requestToken.mock.calls[1]!;
    expect(
      Object.fromEntries(new URLSearchParams(new TextDecoder().decode(body))),
    ).toMatchObject({
      grant_type: "refresh_token",
      refresh_token: "mcp-refresh-1",
      client_id: "client-sintetico",
    });
  });

  it("stores an access that asks for confirmation", async () => {
    const harness = await started();
    harness.setMode("manual");
    expect(await harness.complete((await harness.start()).oauthState)).toBe(
      "connected",
    );
  });

  it("does not store an automatic access", async () => {
    const harness = await started();
    harness.setMode("automatic");
    const { oauthState } = await harness.start();
    expect(await harness.complete(oauthState)).toBe("access_mode_refused");
    expect(await harness.store.readConnection(A, "mcp")).toBeNull();
    expect(harness.callWithToken).toHaveBeenCalledTimes(1);
  });

  it("needs this browser's state, a code and a willing holder", async () => {
    const harness = await started();
    const { oauthState } = await harness.start();
    expect(await harness.complete(oauthState, { cookieState: null })).toBe(
      "state_invalid",
    );
    expect(
      await harness.complete(oauthState, {
        code: null,
        error: "access_denied",
      }),
    ).toBe("denied");
    expect(
      await harness.complete((await harness.start()).oauthState, {
        code: "corto",
      }),
    ).toBe("code_invalid");
    const late = (await harness.start()).oauthState;
    harness.setNow("2026-12-23T15:10:00.000Z");
    expect(await harness.complete(late)).toBe("state_invalid");
    expect(harness.requestToken).not.toHaveBeenCalled();
  });

  it("refuses the other holder's account, known by what is stored", async () => {
    const harness = await started();
    const known = parseMcpHistory(
      syntheticMcpBodies.history([day("2026-12-22")]),
    );
    harness.readLastDay.mockResolvedValue(
      known.ok ? known.value.days[0]! : null,
    );
    harness.setDays([day("2026-12-22", "5000")]);
    expect(await harness.complete((await harness.start()).oauthState)).toBe(
      "account_mismatch",
    );

    harness.requestToken.mockResolvedValueOnce(mcpGrant("1"));
    harness.setDays([day("2026-12-21")]);
    expect(await harness.complete((await harness.start()).oauthState)).toBe(
      "identity_unavailable",
    );
    expect(await harness.store.readConnection(A, "mcp")).toBeNull();

    // Un ajuste chico de IOL no la hace otra cuenta.
    harness.requestToken.mockResolvedValueOnce(mcpGrant("1"));
    harness.setDays([day("2026-12-22", "1005")]);
    expect(await harness.complete((await harness.start()).oauthState)).toBe(
      "connected",
    );
  });

  it("refuses an account another holder already has, or none", async () => {
    const harness = await started();
    await harness.complete((await harness.start()).oauthState);
    harness.requestToken.mockResolvedValueOnce(mcpGrant("1"));
    expect(await harness.complete((await harness.start(B)).oauthState)).toBe(
      "account_taken",
    );
    harness.requestToken.mockResolvedValueOnce(mcpGrant("1"));
    harness.setDays([]);
    expect(await harness.complete((await harness.start(B)).oauthState)).toBe(
      "identity_unavailable",
    );
    expect(await harness.store.readConnection(B, "mcp")).toBeNull();
  });

  it("does not leave for a missing holder or pending rights", async () => {
    const harness = await started();
    const input = {
      holderId: "cccccccc-0000-4000-8000-000000000003",
      assistantAllowed: false,
      callbackUrl: CALLBACK,
    };
    expect(await startIolAuthorization(harness.dependencies, input)).toEqual({
      state: "not_found",
    });
    expect(
      await startIolAuthorization(
        { ...harness.dependencies, rightsBlockedBy: () => ["pending"] },
        { ...input, holderId: A },
      ),
    ).toEqual({ state: "rights_blocked" });
    expect(harness.registerClient).not.toHaveBeenCalled();
  });

  it("turns the assistant off once", async () => {
    const harness = await started();
    await harness.complete((await harness.start()).oauthState);
    expect(await revokeHolderAssistant(harness.dependencies, A)).toBe(true);
    expect(await revokeHolderAssistant(harness.dependencies, A)).toBe(false);
  });
});
