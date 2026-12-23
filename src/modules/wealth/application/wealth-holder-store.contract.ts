import { randomBytes, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { WEALTH_HOLDER_LIMIT } from "@/modules/wealth/domain/wealth-holder";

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
    refreshExpiresAt: "2027-01-22T15:00:00.000Z",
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
      assistantAllowed = true,
    ) {
      expect(
        await store.saveLogin({
          holderId,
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
          connection: null,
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

      expect((await store.readConnection(a))!.accessEnvelope).toEqual(
        first.tokens.accessEnvelope,
      );
      expect((await store.readConnection(b))!.accessEnvelope).toEqual(
        second.tokens.accessEnvelope,
      );

      // La versión de una no escribe ni rechaza en la otra.
      expect(
        await store.completeRefresh(b, first.tokens.tokenVersion, iolTokens()),
      ).toBe(false);
      expect(await store.rejectRefresh(b, first.tokens.tokenVersion, T1)).toBe(
        false,
      );
      expect(await store.deleteConnection(a)).toBe(true);
      expect(await store.readConnection(a)).toBeNull();
      expect(await store.readConnection(b)).toMatchObject({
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
          accountKey: key,
          assistantAllowed: true,
          authorizedAt: T0,
          tokens: iolTokens(),
        });

      expect(await store.checkAccount(a, accountKey)).toBe("ok");
      expect(await store.checkAccount(b, accountKey)).toBe("taken");
      expect(await store.checkAccount(a, newKey())).toBe("mismatch");
      expect(await store.checkAccount(randomUUID(), newKey())).toBe(
        "not_found",
      );

      expect(await attempt(b, accountKey)).toBe("taken");
      expect(await attempt(a, newKey())).toBe("mismatch");
      expect(await attempt(randomUUID(), newKey())).toBe("not_found");
      expect(await store.readConnection(b)).toBeNull();
      expect((await store.readConnection(a))!.tokenVersion).toBe(
        tokens.tokenVersion,
      );
      expect(
        (await store.listHolders()).map((row) => row.assistantAllowed),
      ).toEqual([true, false]);
    });

    it("lets one of two concurrent renewals claim, and an expired claim be taken", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await login(store, a);

      const claims = await Promise.all([
        store.claimRefresh(a, T1, T1_CLAIM),
        store.claimRefresh(a, T1, "2026-12-23T15:15:30.001Z"),
      ]);
      expect(claims.filter((claim) => claim !== null)).toHaveLength(1);
      expect(
        await store.claimRefresh(a, T2, "2026-12-23T15:16:30.000Z"),
      ).not.toBeNull();
    });

    it("saves a late renewal while nobody wrote since, then fences it", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      const { tokens } = await login(store, a);
      await store.claimRefresh(a, T1, T1_CLAIM);
      await store.claimRefresh(a, T2, "2026-12-23T15:16:30.000Z");
      // El segundo recibió un rechazo por un token que el primero ya rotó.
      expect(await store.rejectRefresh(a, tokens.tokenVersion, T2)).toBe(true);
      expect(await store.claimRefresh(a, T2, T2)).toBeNull();

      const renewed = iolTokens({ updatedAt: T2 });
      expect(await store.completeRefresh(a, tokens.tokenVersion, renewed)).toBe(
        true,
      );
      expect(await store.readConnection(a)).toEqual({
        ...renewed,
        authorizedAt: T0,
        rejectedAt: null,
      });
      expect(
        await store.completeRefresh(a, tokens.tokenVersion, iolTokens()),
      ).toBe(false);
      expect(await store.rejectRefresh(a, tokens.tokenVersion, T2)).toBe(false);
    });

    it("releases only its own claim", async () => {
      const store = createStore();
      const a = await holder(store, "Titular A");
      await login(store, a);
      await store.claimRefresh(a, T1, T1_CLAIM);

      await store.releaseRefresh(a, T2);
      expect(await store.claimRefresh(a, T1, T1_CLAIM)).toBeNull();
      await store.releaseRefresh(a, T1_CLAIM);
      expect(await store.claimRefresh(a, T1, T1_CLAIM)).not.toBeNull();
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
      expect(await store.readConnection(a)).toBeNull();
      expect(await store.listEvents(a, 10)).toEqual([]);
      expect(await store.listEvents(b, 10)).toHaveLength(1);

      // Una renovación o un evento en vuelo no la reviven; la cuenta queda libre.
      expect(
        await store.completeRefresh(a, tokens.tokenVersion, iolTokens()),
      ).toBe(false);
      await store.recordEvent(a, event());
      expect(await store.listEvents(a, 10)).toEqual([]);
      const again = await holder(store, "Titular A", T2);
      expect(await store.checkAccount(again, accountKey)).toBe("ok");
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
