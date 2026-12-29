import { describe, expect, it } from "vitest";

import {
  decideMcpTransfer,
  MCP_DAILY_TRANSFER_BYTES,
  mcpDailyUsage,
} from "./mcp-transfer-budget";

describe("mcp-transfer-budget-1.1.0", () => {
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

  it("dice lo gastado, avisa desde el 70 % y da la hora en que vuelve", () => {
    const at = "2026-12-29T23:59:59.000Z";
    expect(mcpDailyUsage(64_040_000, at)).toEqual({
      usedMb: 64,
      limitMb: 300,
      usedPct: 21,
      level: "ok",
      resetsAt: "2026-12-30T00:00:00.000Z",
    });
    expect(mcpDailyUsage(209_999_999, at).level).toBe("ok");
    expect(mcpDailyUsage(210_000_000, at).level).toBe("high");
    expect(mcpDailyUsage(MCP_DAILY_TRANSFER_BYTES - 1, at)).toMatchObject({
      usedPct: 99,
      level: "high",
    });
    expect(mcpDailyUsage(MCP_DAILY_TRANSFER_BYTES, at)).toMatchObject({
      usedPct: 100,
      level: "exhausted",
    });
    // A medianoche en punto el cupo que corre es el del día que empieza.
    expect(mcpDailyUsage(0, "2026-12-30T00:00:00.000Z").resetsAt).toBe(
      "2026-12-31T00:00:00.000Z",
    );
  });
});
