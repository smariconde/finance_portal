import { describe, expect, it } from "vitest";

import {
  boundedJson,
  MCP_RESPONSE_CHAR_LIMIT,
  MCP_TOOLS,
  McpResponseTooLargeError,
} from "./mcp-tool-catalog";

describe("portal-mcp-tools-2.5.0", () => {
  it("sólo el motor: las cuatro de 1.2.0 se retiraron en F14-03, simulate entró en F14-04, write_note en F14-05 los cambios en F14-06, refresh_accounts en F16-10 y las órdenes en F16-13", () => {
    expect(MCP_TOOLS.map((tool) => tool.name)).toEqual([
      "get_overview",
      "get_guide",
      "search",
      "query_data",
      "get_record",
      "simulate",
      "refresh_accounts",
      "request_order",
      "list_orders",
      "write_note",
      "prepare_change",
      "apply_change",
    ]);
  });

  it("una respuesta sobre el tope se rechaza con su tamaño, nunca se corta", () => {
    expect(boundedJson({ a: "x" })).toEqual({ text: '{"a":"x"}', bytes: 9 });
    // 40.000 caracteres aunque cada uno pese más de un byte.
    const fits = "ñ".repeat(MCP_RESPONSE_CHAR_LIMIT - 12);
    expect(boundedJson({ text: fits }).bytes).toBeGreaterThan(
      MCP_RESPONSE_CHAR_LIMIT,
    );
    const large = { text: "x".repeat(MCP_RESPONSE_CHAR_LIMIT) };

    expect(() => boundedJson(large)).toThrow(McpResponseTooLargeError);
  });
});
