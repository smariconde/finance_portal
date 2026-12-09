import { describe, expect, it } from "vitest";

import {
  boundedJson,
  getTradeInputSchema,
  getValuationInputSchema,
  listTradesInputSchema,
  MCP_RESPONSE_CHAR_LIMIT,
  MCP_TOOLS,
  McpResponseTooLargeError,
} from "./mcp-tool-catalog";

describe("portal-mcp-tools-2.0.0", () => {
  it("el motor y las cuatro de 1.2.0, nada que escriba", () => {
    expect(MCP_TOOLS.map((tool) => tool.name)).toEqual([
      "get_overview",
      "get_guide",
      "search",
      "query_data",
      "get_record",
      "list_valuations",
      "get_valuation",
      "list_trades",
      "get_trade",
    ]);
  });

  it("las entradas son cerradas: ni claves extra ni texto libre", () => {
    expect(getValuationInputSchema.parse({ ticker: " brk.b " })).toEqual({
      ticker: "BRK.B",
    });
    expect(
      getValuationInputSchema.safeParse({ ticker: "AAPL", url: "x" }).success,
    ).toBe(false);
    expect(
      getValuationInputSchema.safeParse({ ticker: "1; DROP" }).success,
    ).toBe(false);
    expect(getTradeInputSchema.safeParse({ ref: "77-1" }).success).toBe(true);
    expect(getTradeInputSchema.safeParse({ ref: "../x" }).success).toBe(false);
    expect(listTradesInputSchema.parse({})).toEqual({ limit: 100 });
    expect(
      listTradesInputSchema.safeParse({ from: "2026-11-10", to: "2026-11-01" })
        .success,
    ).toBe(false);
    expect(listTradesInputSchema.safeParse({ limit: 501 }).success).toBe(false);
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
