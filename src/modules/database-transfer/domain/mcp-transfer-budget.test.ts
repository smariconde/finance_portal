import { describe, expect, it } from "vitest";

import {
  decideMcpTransfer,
  MCP_DAILY_TRANSFER_BYTES,
} from "./mcp-transfer-budget";

describe("mcp-transfer-budget-1.0.0", () => {
  it("admits below the cap and refuses at it", () => {
    expect(decideMcpTransfer(0)).toEqual({ allowed: true, usedBytes: 0 });
    expect(decideMcpTransfer(MCP_DAILY_TRANSFER_BYTES - 1).allowed).toBe(true);
    expect(decideMcpTransfer(MCP_DAILY_TRANSFER_BYTES)).toEqual({
      allowed: false,
      reason: "transfer_budget_exhausted",
      usedBytes: MCP_DAILY_TRANSFER_BYTES,
      limitBytes: MCP_DAILY_TRANSFER_BYTES,
    });
  });
});
