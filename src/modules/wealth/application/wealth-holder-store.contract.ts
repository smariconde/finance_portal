import { randomBytes, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { WEALTH_HOLDER_LIMIT } from "@/modules/wealth/domain/wealth-holder";

import type { IolDoor } from "@/modules/wealth/domain/iol-door";

import type { StoredIolTokens, WealthHolderStore } from "./wealth-holder-store";

/**
 * Contrato de los titulares y sus conexiones, corrido contra el doble en memoria
 * y contra PostgreSQL. Cada caso parte de un almacén vacío.
 */
const CREATED = "2026-12-23T14:00:00.000Z";
const CREATED_B = "2026-12-23T14:30:00.000Z";
const T0 = "2026-12-23T15:00:00.000Z";
const T1 = "2026-12-23T15:15:00.000Z";
const T1_CLAIM = "2026-12-23T15:15:30.000Z";
const T2 = "2026-12-23T15:16:00.000Z";

export function iolTokens(
  overrides: Partial<StoredIolTokens> = {},
): StoredIolTokens {
  return {
    accessEnvelope: randomBytes(48),
    accessExpiresAt: T1,
    refreshEnvelope: randomBytes(48),
    refreshExpiresAt: null,
    envelopeVersion: "iol-token-envelope-1.0.0",
    tokenVersion: randomUUID(),
    updatedAt: T0,
    ...overrides,
  };
}

const newKey = () => randomBytes(32).toString("hex");

export function describeWealthHolderStoreContract(
  label: string,
  createStore: () => WealthHolderStore,
): void {
  describe(`wealth holder store contract (${label})`, () => {
    async function holder(
      store: WealthHolderStore,
      name: string,
      now = CREATED,
    ): Promise<string> {
      const holderId = randomUUID();
      expect(
        await store.createHolder({ holderId, name, currency: "ARS", now }),
      ).toBe("saved");
      return holderId;
    }

    async function login(
      store: WealthHolderStore,
      holderId: string,
      accountKey = newKey(),
      tokens = iolTokens(),
      assistantAllowed: boolean | null = true,
      door: IolDoor = "mcp",
    ) {
      expect(
        await store.saveLogin({
          holderId,
          door,
          clientId: door === "mcp" ? "client-sintetico" : null,
          accountKey,
          assistantAllowed,
          authorizedAt: T0,
          tokens,
        }),
      ).toBe("ok");
      return { accountKey, tokens };
    }

    const event = (code = "connected") =>
      ({
        eventId: randomUUID(),
        kind: "connected",
        code,
        occurredAt: T0,
      }) as const;

    it("creates holders without account, connection or assistant permission", async () => {
      const store = createStore();
      const holderId = await holder(store, "Titular A");

      expect(await store.listHolders()).toEqual([
        {
          holderId,
          name: "Titular A",
          currency: "ARS",
          assistantAllowed: false,
          createdAt: CREATED,
          accountBound: false,
          connections: { mcp: null, api: null },
        },
      ]);
    });

    it("refuses a repeated name, whatever its case, and a holder past the limit", async () => {
      const store = createStore();
      const first = await holder(store, "Titular A");
      const second = await holder(store, "Titular B");
      const repeated = { name: "TITULAR a", currency: "USD", now: T1 } as const;

      expect(
        await store.createHolder({ holderId: randomUUID(), ...repeated }),
      ).toBe("duplicate_name");
      expect(await store.updateHolder({ holderId: second, ...repeated })).toBe(
        "duplicate_name",
      );
      expect(await store.updateHolder({ holderId: first, ...repeated })).toBe(
        "saved",
      );
      expect(
        await store.updateHolder({
          holderId: randomUUID(),
          name: "Otro",
          currency: "ARS",
          now: T1,
        }),
      ).toBe("not_found");

      for (let index = 2; index < WEALTH_HOLDER_LIMIT; index += 1) {
        await holder(store, `Titular ${index}`);
      }
      expect(
        await store.createHolder({
          holderId: randomUUID(),
          name: "De más",
          currency: "ARS",
          now: T0,
        }),
      ).toBe("limit");
    });

    it("keeps each holder's connection apart", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const b = await holder(store, "Titular B", CREATED_B);
      const first = await login(store, a);
      const second = await login(store, b);

      expect((await store.readConnection(a, "mcp"))!.accessEnvelope).toEqual(
        first.tokens.accessEnvelope,
      );
      expect((await store.readConnection(b, "mcp"))!.accessEnvelope).toEqual(
        second.tokens.accessEnvelope,
      );

      // La versión de una no escribe ni rechaza en la otra.
      expect(
        await store.completeRefresh(
          b,
          "mcp",
          first.tokens.tokenVersion,
          iolTokens(),
        ),
      ).toBe(false);
      expect(
        await store.rejectRefresh(b, "mcp", first.tokens.tokenVersion, T1),
      ).toBe(false);
      expect(await store.deleteConnections(a)).toBe(true);
      expect(await store.readConnection(a, "mcp")).toBeNull();
      expect(await store.readConnection(b, "mcp")).toMatchObject({
        tokenVersion: second.tokens.tokenVersion,
        rejectedAt: null,
      });
    });

    it("ties one account to one holder", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const b = await holder(store, "Titular B", CREATED_B);
      const { accountKey, tokens } = await login(store, a);
      const attempt = (holderId: string, key: string) =>
        store.saveLogin({
          holderId,
          door: "mcp",
          clientId: "client-sintetico",
          accountKey: key,
          assistantAllowed: true,
          authorizedAt: T0,
          tokens: iolTokens(),
        });

      expect(await store.checkAccount(a, "mcp", accountKey)).toBe("ok");
      expect(await store.checkAccount(b, "mcp", accountKey)).toBe("taken");
      expect(await store.checkAccount(a, "mcp", newKey())).toBe("mismatch");
      expect(await store.checkAccount(randomUUID(), "mcp", newKey())).toBe(
        "not_found",
      );

      expect(await attempt(b, accountKey)).toBe("taken");
      expect(await attempt(a, newKey())).toBe("mismatch");
      expect(await attempt(randomUUID(), newKey())).toBe("not_found");
      expect(await store.readConnection(b, "mcp")).toBeNull();
      expect((await store.readConnection(a, "mcp"))!.tokenVersion).toBe(
        tokens.tokenVersion,
      );
      expect(
        (await store.listHolders()).map((row) => row.assistantAllowed),
      ).toEqual([true, false]);
    });

    it("keeps a holder's two doors apart", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const b = await holder(store, "Titular B", CREATED_B);
      const mcp = await login(store, a);
      const sheets = iolTokens({
        refreshExpiresAt: "2026-12-23T15:20:00.000Z",
      });
      const username = newKey();
      // La sesión de la API no toca el permiso del asistente.
      await login(store, a, username, sheets, null, "api");

      expect((await store.listHolders())[0]).toMatchObject({
        assistantAllowed: true,
        accountBound: true,
        connections: {
          mcp: { refreshExpiresAt: null },
          api: { refreshExpiresAt: "2026-12-23T15:20:00.000Z" },
        },
      });
      expect(await store.checkAccount(b, "api", username)).toBe("taken");
      expect(await store.checkAccount(b, "mcp", username)).toBe("ok");
      expect(await store.claimRefresh(a, "api", T1, T1_CLAIM)).not.toBeNull();
      expect(await store.claimRefresh(a, "mcp", T1, T1_CLAIM)).not.toBeNull();
      expect(await store.rejectRefresh(a, "api", sheets.tokenVersion, T1)).toBe(
        true,
      );
      expect(await store.readConnection(a, "mcp")).toMatchObject({
        tokenVersion: mcp.tokens.tokenVersion,
        rejectedAt: null,
      });
      expect(await store.deleteConnections(a)).toBe(true);
      expect(await store.readConnection(a, "api")).toBeNull();
      expect(await store.deleteConnections(a)).toBe(false);
    });

    it("hands an authorization over once, before it expires", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const issue = (holderId: string, stateHash = randomBytes(32)) =>
        store
          .issueAuthorization({
            stateHash,
            holderId,
            clientId: "client-sintetico",
            verifierEnvelope: Buffer.alloc(48, 7),
            assistantAllowed: false,
            createdAt: T0,
            expiresAt: T1,
          })
          .then((issued) => (issued ? stateHash : null));

      const hash = (await issue(a))!;
      expect(await store.consumeAuthorization(randomBytes(32), T0)).toBeNull();
      const taken = await Promise.all([
        store.consumeAuthorization(hash, T0),
        store.consumeAuthorization(hash, T0),
      ]);
      expect(taken.filter((row) => row !== null)).toEqual([
        {
          holderId: a,
          clientId: "client-sintetico",
          verifierEnvelope: Buffer.alloc(48, 7),
          assistantAllowed: false,
        },
      ]);

      const late = (await issue(a))!;
      expect(await store.consumeAuthorization(late, T1)).toBeNull();
      expect(await issue(randomUUID())).toBeNull();
      const orphan = (await issue(a))!;
      await store.deleteHolder(a, { deletionId: randomUUID(), now: T0 });
      expect(await store.consumeAuthorization(orphan, T0)).toBeNull();
    });

    it("lets one of two concurrent renewals claim, and an expired claim be taken", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await login(store, a);

      const claims = await Promise.all([
        store.claimRefresh(a, "mcp", T1, T1_CLAIM),
        store.claimRefresh(a, "mcp", T1, "2026-12-23T15:15:30.001Z"),
      ]);
      expect(claims.filter((claim) => claim !== null)).toHaveLength(1);
      expect(
        await store.claimRefresh(a, "mcp", T2, "2026-12-23T15:16:30.000Z"),
      ).not.toBeNull();
    });

    it("saves a late renewal while nobody wrote since, then fences it", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const { tokens } = await login(store, a);
      await store.claimRefresh(a, "mcp", T1, T1_CLAIM);
      await store.claimRefresh(a, "mcp", T2, "2026-12-23T15:16:30.000Z");
      // El segundo recibió un rechazo por un token que el primero ya rotó.
      expect(await store.rejectRefresh(a, "mcp", tokens.tokenVersion, T2)).toBe(
        true,
      );
      expect(await store.claimRefresh(a, "mcp", T2, T2)).toBeNull();

      const renewed = iolTokens({ updatedAt: T2 });
      expect(
        await store.completeRefresh(a, "mcp", tokens.tokenVersion, renewed),
      ).toBe(true);
      expect(await store.readConnection(a, "mcp")).toEqual({
        ...renewed,
        authorizedAt: T0,
        rejectedAt: null,
        clientId: "client-sintetico",
      });
      expect(
        await store.completeRefresh(a, "mcp", tokens.tokenVersion, iolTokens()),
      ).toBe(false);
      expect(await store.rejectRefresh(a, "mcp", tokens.tokenVersion, T2)).toBe(
        false,
      );
    });

    it("releases only its own claim", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await login(store, a);
      await store.claimRefresh(a, "mcp", T1, T1_CLAIM);

      await store.releaseRefresh(a, "mcp", T2);
      expect(await store.claimRefresh(a, "mcp", T1, T1_CLAIM)).toBeNull();
      await store.releaseRefresh(a, "mcp", T1_CLAIM);
      expect(await store.claimRefresh(a, "mcp", T1, T1_CLAIM)).not.toBeNull();
    });

    it("turns the assistant off once", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await login(store, a);

      expect(await store.revokeAssistant(a, T1)).toBe(true);
      expect(await store.revokeAssistant(a, T1)).toBe(false);
      expect((await store.listHolders())[0]!.assistantAllowed).toBe(false);
    });

    it("deletes a holder with everything of theirs and nothing of the other", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const b = await holder(store, "Titular B", CREATED_B);
      const { accountKey, tokens } = await login(store, a);
      await login(store, b);
      await store.recordEvent(a, event());
      await store.recordEvent(b, event());

      const deletion = { deletionId: randomUUID(), now: T2 };
      expect(await store.deleteHolder(a, deletion)).toBe(true);
      expect(
        await store.deleteHolder(a, { deletionId: randomUUID(), now: T2 }),
      ).toBe(false);

      expect((await store.listHolders()).map((row) => row.holderId)).toEqual([
        b,
      ]);
      expect(await store.readConnection(a, "mcp")).toBeNull();
      expect(await store.listEvents(a, 10)).toEqual([]);
      expect(await store.listEvents(b, 10)).toHaveLength(1);

      // Una renovación o un evento en vuelo no la reviven; la cuenta queda libre.
      expect(
        await store.completeRefresh(a, "mcp", tokens.tokenVersion, iolTokens()),
      ).toBe(false);
      await store.recordEvent(a, event());
      expect(await store.listEvents(a, 10)).toEqual([]);
      const again = await holder(store, "Titular A", T2);
      expect(await store.checkAccount(again, "mcp", accountKey)).toBe("ok");
    });

    it("lists a holder's events newest first", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await store.recordEvent(a, event("first"));
      await store.recordEvent(a, { ...event("second"), occurredAt: T1 });

      expect((await store.listEvents(a, 1)).map((row) => row.code)).toEqual([
        "second",
      ]);
    });
  });
}
