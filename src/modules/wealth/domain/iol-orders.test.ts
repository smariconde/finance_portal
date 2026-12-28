import { describe, expect, it } from "vitest";

import { syntheticMcpBodies as bodies } from "@/modules/wealth/infrastructure/synthetic-iol-account";

import {
  orderCallBody,
  orderRequestSchema,
  parseOrderReply,
} from "./iol-orders";

const call = (order: object) =>
  JSON.parse(
    new TextDecoder().decode(orderCallBody(orderRequestSchema.parse(order))),
  ).params;
const base = {
  kind: "order",
  side: "buy",
  symbol: " synx ",
  type: "limit",
  settlement: "t0",
};

describe("iol-orders-1.0.0", () => {
  it("arma cada pedido con los parámetros de IOL, sin mandar un motivo", () => {
    expect(call({ ...base, quantity: 3, limitPrice: 10.5 })).toEqual({
      name: "validate_order",
      arguments: {
        asset: "SYNX",
        market: "BCBA",
        side: "buy",
        type: "limit",
        settlement_term: "t0",
        quantity: 3,
        limit_price: 10.5,
      },
    });
    expect(
      call({ kind: "repo", currency: "ARS", amount: 5000, days: 7 }),
    ).toEqual({
      name: "validate_caucion",
      arguments: {
        amount: 5000,
        days: 7,
        currency: "ARS",
        caucion_type: "colocadora",
      },
    });
    expect(
      call({ kind: "fund_subscription", symbol: "FCISYN", amount: 10 }),
    ).toEqual({
      name: "validate_fci_subscription",
      arguments: { asset: "FCISYN", amount: 10 },
    });
    expect(
      call({ kind: "fund_redemption", symbol: "FCISYN", all: true }),
    ).toEqual({
      name: "validate_fci_redemption",
      arguments: { asset: "FCISYN", is_total: true },
    });
  });

  it.each([
    ["sin cantidad ni monto", { ...base, limitPrice: 1 }],
    ["con los dos", { ...base, limitPrice: 1, quantity: 1, amount: 1 }],
    ["límite sin precio", { ...base, quantity: 1 }],
    [
      "a mercado con precio",
      { ...base, type: "market", quantity: 1, limitPrice: 1 },
    ],
    ["un stop", { ...base, type: "stop", quantity: 1 }],
    ["cantidad cero", { ...base, quantity: 0, limitPrice: 1 }],
    [
      "tomar caución",
      {
        kind: "repo",
        currency: "ARS",
        amount: 1,
        days: 1,
        caucion_type: "tomadora",
      },
    ],
    [
      "un campo de más",
      { ...base, quantity: 1, limitPrice: 1, ddjj_accept_token: "x" },
    ],
    [
      "rescate ambiguo",
      { kind: "fund_redemption", symbol: "F", all: true, quantity: 1 },
    ],
  ])("rechaza %s", (_, order) => {
    expect(orderRequestSchema.safeParse(order).success).toBe(false);
  });

  it("entrega sólo un enlace de confirmación de IOL", () => {
    const at = "2026-12-28T15:03:00Z";
    const good = "https://mcp.invertironline.com/confirm/abcdefgh1234";
    expect(parseOrderReply(bodies.orderLink(good, at))).toMatchObject({
      ok: true,
      value: { state: "link", link: good },
    });
    for (const link of [
      // Ésta cambia el modo de la cuenta.
      "https://mcp.invertironline.com/settings/abcdefgh1234",
      "https://mcp.invertironline.com.otro.com/confirm/abcdefgh1234",
      "http://mcp.invertironline.com/confirm/abcdefgh1234",
      "https://mcp.invertironline.com/confirm/../settings/abcdefgh",
      "https://mcp.invertironline.com/confirm/abcdefgh?x=1",
    ])
      expect(parseOrderReply(bodies.orderLink(link, at)).ok, link).toBe(false);
  });

  it("lee el rechazo y la declaración, con el texto acotado", () => {
    const parsed = parseOrderReply(
      bodies.orderRejected("MS-ORD-0009", `Sin\\nsaldo ${"x".repeat(900)}`),
    );
    if (!parsed.ok || parsed.value.state !== "rejected") throw new Error();
    expect(parsed.value.messages[0]!.text).toHaveLength(400);
    expect(parsed.value.messages[0]!.text).toMatch(/^Sin saldo/u);
    expect(
      parseOrderReply(
        bodies.tool(`{"result":{"status":"requires_ddjj","message":"Falta."}}`),
      ),
    ).toEqual({
      ok: true,
      value: { state: "needs_declaration", message: "Falta." },
    });
  });
});
