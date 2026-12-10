import { beforeAll, describe, expect, it } from "vitest";

import {
  syntheticPortal,
  type SyntheticPortal,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";

import { createSyntheticOwnerMcp } from "./synthetic-owner-mcp";

const TOKEN = Buffer.alloc(32, 9).toString("base64url");

let portal: SyntheticPortal;
beforeAll(async () => {
  portal = await syntheticPortal();
});

function call(name: string, args: object, token = TOKEN) {
  return new Request("http://127.0.0.1:4000/mcp", {
    method: "POST",
    headers: {
      host: "127.0.0.1:4000",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
}

describe("el MCP del portal sintético", () => {
  it("sirve las herramientas de /mcp con las mismas puertas", async () => {
    const handle = createSyntheticOwnerMcp(portal, {
      token: TOKEN,
      hostname: "127.0.0.1",
    });

    const list = await handle(call("query_data", { dataset: "companies" }));
    expect(list.status).toBe(200);
    const text = await list.text();
    for (const ticker of ["FXCO", "NORX", "LUNQ", "SURQ", "NOVQ"])
      expect(text).toContain(ticker);

    const trades = await (
      await handle(
        call("query_data", {
          dataset: "trades",
          filters: [{ field: "status", op: "eq", value: "closed" }],
          summaries: [{ fn: "count" }],
          limit: 1,
        }),
      )
    ).text();
    expect(trades).toContain('\\"total\\":45');

    expect(
      (
        await handle(
          call(
            "query_data",
            { dataset: "trades" },
            Buffer.alloc(32).toString("base64url"),
          ),
        )
      ).status,
    ).toBe(401);
  });

  it("no sirve la cuenta ni sus IDs internos", async () => {
    const handle = createSyntheticOwnerMcp(portal, {
      token: TOKEN,
      hostname: "127.0.0.1",
    });
    const text = await (
      await handle(call("query_data", { dataset: "trades", limit: 200 }))
    ).text();
    expect(text).not.toContain("0".repeat(64));
    expect(text).not.toContain("accountKey");
  });
});
