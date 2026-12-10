import { describe, expect, it } from "vitest";

import { parseTranscript } from "./transcript";

const line = (value: unknown) => JSON.stringify(value);

describe("parseTranscript", () => {
  it("lee las llamadas al MCP, sus respuestas y la respuesta estructurada", () => {
    const stream = [
      line({
        type: "system",
        subtype: "init",
        model: "claude-sonnet",
        mcp_servers: [
          { name: "portal", status: "connected" },
          { name: "otro", status: "failed" },
        ],
      }),
      line({
        type: "assistant",
        message: {
          content: [
            { type: "text", text: "Miro." },
            {
              type: "tool_use",
              id: "a",
              name: "mcp__portal__list_trades",
              input: {},
            },
            { type: "tool_use", id: "b", name: "StructuredOutput", input: {} },
          ],
        },
      }),
      line({
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "a",
              content: [{ type: "text", text: '{"trades":[]}' }],
              is_error: true,
            },
          ],
        },
      }),
      "no es JSON",
      line({
        type: "result",
        subtype: "success",
        total_cost_usd: 0.02,
        duration_ms: 900,
        structured_output: {
          status: "unavailable",
          answer: [],
          figures: [],
          summary: "No está.",
        },
      }),
    ].join("\n");

    expect(parseTranscript(stream)).toEqual({
      calls: [{ tool: "list_trades", response: '{"trades":[]}', failed: true }],
      answer: {
        status: "unavailable",
        answer: [],
        figures: [],
        summary: "No está.",
      },
      failure: null,
      model: "claude-sonnet",
      costUsd: 0.02,
      durationMs: 900,
      connected: ["portal"],
    });
  });

  it("sin resultado o con uno que no cumple el schema no hay respuesta", () => {
    expect(parseTranscript("").failure).toBe("no_result");
    const malformed = parseTranscript(
      line({
        type: "result",
        subtype: "error_max_budget_usd",
        structured_output: { status: "maybe" },
      }),
    );
    expect(malformed.answer).toBeNull();
    expect(malformed.failure).toBe("error_max_budget_usd");
  });
});
