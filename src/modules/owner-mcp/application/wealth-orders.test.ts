import { describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  SYNTHETIC_LINK,
  SYNTHETIC_REJECTION,
  syntheticOrders,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-orders";
import {
  SYNTHETIC_NOW,
  syntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { syntheticEngineReaders } from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";

import { EngineError, requestOrderInputSchema } from "../domain/engine-inputs";
import { createMcpEngine } from "./mcp-engine";
import type { AssistantOrders, OrderAccount } from "./wealth-orders";

const portal = await syntheticPortal();
const engine = (orders: AssistantOrders | null) =>
  createMcpEngine({
    readers: syntheticEngineReaders(portal),
    registry: DEMO_SOURCE_REGISTRY,
    orders,
  });
const ask = (holder: string, side = "sell") =>
  requestOrderInputSchema.parse({
    requestId: "11111111-1111-4111-8111-111111111111",
    holder,
    order: {
      kind: "order",
      side,
      symbol: "SYNX",
      type: "market",
      settlement: "t1",
      quantity: 1,
    },
  });
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.catch((caught: unknown) => caught);
  return error instanceof EngineError ? error.code : null;
};
const account = (patch: Partial<OrderAccount>): OrderAccount => ({
  holderId: "a",
  label: "Titular A",
  allowed: true,
  connection: "connected",
  ...patch,
});

describe("órdenes desde el agente", () => {
  it("devuelve el enlace y después lo lista, sin el identificador interno", async () => {
    const mcp = engine(syntheticOrders(SYNTHETIC_NOW));
    expect(await mcp.requestOrder(ask("Titular A"))).toMatchObject({
      holder: "Titular A",
      state: "link",
      link: SYNTHETIC_LINK,
      nextStep: expect.stringContaining("No lo abras"),
    });
    const listed = JSON.stringify(await mcp.listOrders("Titular A"));
    expect(listed).toContain("link_sent");
    expect(listed).not.toContain("holderId");
    expect(listed).not.toContain(SYNTHETIC_LINK);
    const again = await mcp.requestOrder(ask("Titular A"));
    expect(again).toMatchObject({ state: "already_requested" });
    expect(JSON.stringify(again)).not.toContain("holderId");
  });

  it("dice el rechazo de IOL y que una cuenta de sólo lectura no opera", async () => {
    const mcp = engine(syntheticOrders(SYNTHETIC_NOW));
    expect(await mcp.requestOrder(ask("Titular A", "buy"))).toMatchObject({
      state: "rejected",
      messages: [{ code: SYNTHETIC_REJECTION }],
    });
    expect(
      await engine(syntheticOrders(SYNTHETIC_NOW)).requestOrder(
        ask("Titular B"),
      ),
    ).toMatchObject({ state: "read_only_access" });
  });

  it("sin permiso, sin conexión o sin ese titular no llega a IOL", async () => {
    const over = (patch: Partial<OrderAccount>) =>
      engine({
        ...syntheticOrders(SYNTHETIC_NOW, [account(patch)]),
        request: () => {
          throw new Error("no debía pedirse");
        },
      }).requestOrder(ask("Titular A"));
    expect(await codeOf(over({ allowed: false }))).toBe(
      "holder_permission_off",
    );
    expect(await codeOf(over({ connection: "expired" }))).toBe("not_connected");
    expect(await codeOf(over({ label: "Titular C" }))).toBe("not_found");
    expect(await codeOf(engine(null).listOrders("Titular A"))).toBe(
      "wealth_unavailable",
    );
  });
});
