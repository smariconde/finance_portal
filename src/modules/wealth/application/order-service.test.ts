import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { orderRequestSchema } from "@/modules/wealth/domain/iol-orders";
import { createInMemoryOrderRequestStore } from "@/modules/wealth/infrastructure/in-memory-order-request-store";
import { syntheticMcpBodies as bodies } from "@/modules/wealth/infrastructure/synthetic-iol-account";

import { describeOrderRequestStoreContract } from "./order-request-store.contract";
import { readOrders, requestOrder } from "./order-service";

describeOrderRequestStoreContract("in memory", async () => ({
  store: createInMemoryOrderRequestStore((holder) => holder !== "denied"),
  holder: "a",
  denied: "denied",
}));

const NOW = "2026-12-28T15:00:00.000Z";
const LINK = "https://mcp.invertironline.com/confirm/enlace-sintetico";
const sale = orderRequestSchema.parse({
  kind: "order",
  side: "sell",
  symbol: "synx",
  type: "market",
  settlement: "t1",
  quantity: 1,
});

function setup(
  answer: () => Uint8Array | Error | number = () =>
    bodies.orderLink(LINK, "2026-12-28T15:03:00.123456Z"),
  mode = "manual",
) {
  const calls: { source: string; tool: string; holder?: string }[] = [];
  const egress: EgressFetch = async (request) => {
    const { params } = JSON.parse(new TextDecoder().decode(request.body));
    calls.push({
      source: request.sourceId,
      tool: params.name,
      holder: request.credentialSubject,
    });
    const reply =
      params.name === "get_access_mode"
        ? bodies.mode(mode)
        : params.name === "get_activities"
          ? bodies.activities(
              [bodies.movement("1", "2026-12-28")],
              [bodies.operation("77", "2026-12-28")],
            )
          : answer();
    if (reply instanceof Error) throw reply;
    const [status, body] =
      typeof reply === "number" ? [reply, new Uint8Array()] : [200, reply];
    return {
      status,
      body,
      byteLength: body.byteLength,
      fetchedAt: NOW,
      retryAfter: null,
    };
  };
  const dependencies = {
    egress,
    store: createInMemoryOrderRequestStore(),
    now: () => NOW,
  };
  return {
    calls,
    store: dependencies.store,
    ask: (requestId: string = randomUUID(), order = sale) =>
      requestOrder(dependencies, { requestId, holderId: "a", order }),
    read: () => readOrders(dependencies, "a"),
  };
}
const validations = (calls: { tool: string }[]) =>
  calls.filter(({ tool }) => tool.startsWith("validate_")).length;

describe("pedir una orden", () => {
  it("comprueba el modo, valida y devuelve el enlace sin guardarlo", async () => {
    const { ask, calls, store } = setup();
    expect(await ask()).toEqual({
      state: "link",
      link: LINK,
      expiresAt: "2026-12-28T15:03:00.123Z",
      warnings: [],
    });
    expect(calls).toEqual([
      { source: "iol-mcp", tool: "get_access_mode", holder: "a" },
      { source: "iol-mcp-orders", tool: "validate_order", holder: "a" },
    ]);
    const stored = await store.list("a", 10);
    expect(stored).toMatchObject([{ status: "link_sent" }]);
    expect(JSON.stringify(stored)).not.toContain("enlace-sintetico");
  });

  it("el mismo pedido dos veces valida una sola", async () => {
    const { ask, calls } = setup();
    const requestId = randomUUID();
    await ask(requestId);
    expect(await ask(requestId)).toMatchObject({
      state: "already_requested",
      previous: { status: "link_sent" },
    });
    // Con otro identificador, mientras el enlace vive, tampoco.
    expect(await ask()).toMatchObject({ state: "link_open" });
    expect(
      await ask(requestId, {
        ...sale,
        kind: "order",
        quantity: 2,
      } as typeof sale),
    ).toEqual({ state: "request_id_reused" });
    expect(validations(calls)).toBe(1);
  });

  it.each([
    ["read_only", "read_only_access"],
    ["automatic", "access_mode_refused"],
    ["otro", "access_mode_refused"],
  ])("con la cuenta en %s no valida nada", async (mode, state) => {
    const { ask, calls, store } = setup(undefined, mode);
    expect(await ask()).toEqual({ state });
    expect(validations(calls)).toBe(0);
    expect(await store.list("a", 1)).toMatchObject([
      { status: "failed", code: state },
    ]);
  });

  it("sin una respuesta útil no reintenta y lo deja anotado", async () => {
    const lost = Object.assign(new Error("host secreto"), { code: "timeout" });
    for (const [answer, code] of [
      [() => lost, "timeout"],
      [() => 503, "http_503"],
      [() => bodies.tool(`{"status":"otra"}`), "schema_changed"],
      [() => bodies.tool(`{"status":"validated"}`), "validated_without_link"],
    ] as const) {
      const { ask, calls, store } = setup(answer);
      const requestId = randomUUID();
      expect(await ask(requestId)).toEqual({ state: "failed", code });
      expect(await ask(requestId)).toMatchObject({
        state: "already_requested",
        previous: { status: "failed", code },
      });
      expect(validations(calls)).toBe(1);
      expect(await store.list("a", 5)).toHaveLength(1);
    }
  });

  it("un rechazo trae los mensajes de IOL y guarda sólo su código", async () => {
    const { ask, store } = setup(() =>
      bodies.orderRejected("MS-ORD-0009", "No hay saldo."),
    );
    expect(await ask()).toEqual({
      state: "rejected",
      messages: [{ code: "MS-ORD-0009", text: "No hay saldo." }],
    });
    const [stored] = await store.list("a", 1);
    expect(stored).toMatchObject({ status: "rejected", code: "MS-ORD-0009" });
    expect(JSON.stringify(stored)).not.toContain("saldo");
  });

  it("list_orders trae lo pedido y las operaciones de IOL, sin movimientos", async () => {
    const { ask, read } = setup();
    await ask();
    const { requests, operations, code } = await read();
    expect(requests).toHaveLength(1);
    expect(operations?.map((row) => row.externalId)).toEqual(["77@2026-12-28"]);
    expect(code).toBeNull();
  });
});
