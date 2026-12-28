import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  orderRequestSchema,
  type OrderRequest,
} from "@/modules/wealth/domain/iol-orders";

import type { OrderRequestStore } from "./order-request-store";

const AT = "2026-12-28T15:00:00.000Z";
const later = (minutes: number) =>
  new Date(Date.parse(AT) + minutes * 60_000).toISOString();
const sale = orderRequestSchema.parse({
  kind: "order",
  side: "sell",
  symbol: "SYNX",
  type: "limit",
  settlement: "t1",
  quantity: 1,
  limitPrice: 10.5,
});
const repo: OrderRequest = {
  kind: "repo",
  currency: "ARS",
  amount: 100_000,
  days: 7,
};
const LINK = {
  status: "link_sent",
  code: null,
  linkExpiresAt: later(3),
} as const;

/** Contrato de los pedidos, contra el doble en memoria y contra PostgreSQL. */
export function describeOrderRequestStoreContract(
  label: string,
  /** `holder` da permiso; `denied` lo tiene apagado. */
  create: () => Promise<{
    readonly store: OrderRequestStore;
    readonly holder: string;
    readonly denied: string;
  }>,
) {
  describe(`order request store, ${label}`, () => {
    it("el mismo identificador se anota una sola vez y devuelve lo guardado", async () => {
      const { store, holder } = await create();
      const open = {
        requestId: randomUUID(),
        holderId: holder,
        order: sale,
        now: AT,
      };
      expect(await store.open(open)).toEqual({ state: "opened" });
      await store.answer(open.requestId, LINK, later(1));
      // Una segunda respuesta no pisa la primera.
      await store.answer(
        open.requestId,
        { status: "failed", code: "tarde", linkExpiresAt: null },
        later(2),
      );
      expect(await store.open({ ...open, now: later(60) })).toEqual({
        state: "known",
        request: {
          requestId: open.requestId,
          holderId: holder,
          kind: "order",
          order: sale,
          status: "link_sent",
          code: null,
          requestedAt: AT,
          answeredAt: later(1),
          linkExpiresAt: later(3),
        },
      });
      expect(await store.list(holder, 10)).toHaveLength(1);
    });

    it("la misma orden no abre otro enlace hasta que vence el primero", async () => {
      const { store, holder } = await create();
      const ask = (
        order: OrderRequest,
        now: string,
        requestId = randomUUID(),
      ) => store.open({ requestId, holderId: holder, order, now });
      const first = randomUUID();
      await ask(sale, AT, first);
      // Sin respuesta todavía: pudo quedar un enlace.
      expect(await ask(sale, later(1))).toMatchObject({ state: "link_open" });
      await store.answer(first, LINK, later(1));
      expect(await ask(sale, later(2))).toMatchObject({
        state: "link_open",
        request: { requestId: first },
      });
      expect(await ask(repo, later(2))).toEqual({ state: "opened" });
      expect(await ask(sale, later(4))).toEqual({ state: "opened" });
      expect((await store.list(holder, 10)).map(({ kind }) => kind)).toEqual([
        "order",
        "repo",
        "order",
      ]);
    });

    it("un rechazo o una falla no frenan el próximo pedido", async () => {
      const { store, holder } = await create();
      for (const status of ["rejected", "failed"] as const) {
        const requestId = randomUUID();
        expect(
          await store.open({
            requestId,
            holderId: holder,
            order: sale,
            now: AT,
          }),
        ).toEqual({ state: "opened" });
        await store.answer(
          requestId,
          { status, code: "MS-ORD-0009", linkExpiresAt: null },
          AT,
        );
      }
    });

    it("dos pedidos iguales a la vez abren uno solo", async () => {
      const { store, holder } = await create();
      const results = await Promise.all(
        [randomUUID(), randomUUID()].map((requestId) =>
          store.open({ requestId, holderId: holder, order: sale, now: AT }),
        ),
      );
      expect(results.map(({ state }) => state).sort()).toEqual([
        "link_open",
        "opened",
      ]);
    });

    it("sin permiso del titular no se anota nada", async () => {
      const { store, denied } = await create();
      expect(
        await store.open({
          requestId: randomUUID(),
          holderId: denied,
          order: sale,
          now: AT,
        }),
      ).toEqual({ state: "not_allowed" });
      expect(await store.list(denied, 10)).toEqual([]);
    });
  });
}
