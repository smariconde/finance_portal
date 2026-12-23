import { describe, expect, it, vi } from "vitest";

import { createInMemoryWealthHolderStore } from "@/modules/wealth/infrastructure/in-memory-wealth-holder-store";

import {
  connectIolHolder,
  disconnectIolHolder,
  provideIolAccessToken,
  revokeHolderAssistant,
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
  const requestToken = vi.fn<(body: Uint8Array) => Promise<Reply>>();
  const dependencies: IolConnectionDependencies = {
    store,
    tokenKey: Buffer.alloc(32, 5),
    accountHmacKey: Buffer.alloc(32, 6),
    requestToken,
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
    dependencies,
    setNow: (value: string) => {
      now = value;
    },
    connect: (holderId = A, username = USERNAME, assistantAllowed = true) =>
      connectIolHolder(dependencies, {
        holderId,
        username,
        password: PASSWORD,
        assistantAllowed,
      }),
    sent: (call: number) =>
      JSON.parse(new TextDecoder().decode(requestToken.mock.calls[call]![0])),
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
          await Promise.all([store.readConnection(A), store.readConnection(B)])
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
      assistantAllowed: true,
      connection: {
        authorizedAt: T0,
        refreshExpiresAt: "2027-01-22T15:00:00.000Z",
        rejectedAt: null,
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
    expect(await harness.store.readConnection(A)).toBeNull();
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
          assistantAllowed: false,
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
  ) => provideIolAccessToken(harness.dependencies, holderId);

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
    const a = (await harness.store.readConnection(A))!;
    const b = (await harness.store.readConnection(B))!;
    await harness.store.completeRefresh(B, b.tokenVersion, {
      ...b,
      accessEnvelope: a.accessEnvelope,
    });

    expect(await provide(harness, B)).toBeUndefined();
    expect((await harness.store.readConnection(B))!.rejectedAt).toBe(T0);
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
    expect(await harness.store.readConnection(A)).toMatchObject({
      authorizedAt: T0,
      refreshExpiresAt: "2027-01-22T15:40:00.000Z",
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
    expect((await harness.store.readConnection(A))!.rejectedAt).toBeNull();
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
    expect(await harness.store.readConnection(A)).toBeNull();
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

    expect(await revokeHolderAssistant(harness.dependencies, A)).toBe(true);
    expect(await revokeHolderAssistant(harness.dependencies, A)).toBe(false);
    expect(await disconnectIolHolder(harness.dependencies, A)).toBe(true);
    expect(await disconnectIolHolder(harness.dependencies, A)).toBe(false);

    expect(
      (await harness.store.listEvents(A, 10)).map((row) => row.kind),
    ).toEqual(["disconnected", "assistant_revoked", "connected"]);
    const [, b] = await harness.store.listHolders();
    expect(b).toMatchObject({ assistantAllowed: true });
    expect(b!.connection).not.toBeNull();
  });
});
