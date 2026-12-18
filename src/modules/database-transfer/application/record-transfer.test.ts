import { describe, expect, it } from "vitest";

import { createInMemoryTransferStore } from "../infrastructure/in-memory-transfer-store";
import {
  recordTransfer,
  TRANSFER_ALERT_RETRY_MS,
  type TransferAlertMemo,
} from "./record-transfer";

const GB = 1_000_000_000;

function harness(options: { send?: "ok" | "fail" | "none" } = {}) {
  const store = createInMemoryTransferStore();
  const sent: string[] = [];
  let now = "2026-12-20T12:00:00.000Z";
  const mode = options.send ?? "ok";
  const dependencies = {
    store,
    send:
      mode === "none"
        ? null
        : async (text: string) => {
            sent.push(text);
            return mode === "ok" ? null : "http_502";
          },
    now: () => now,
  };
  const memo: TransferAlertMemo = new Map();
  return {
    store,
    sent,
    memo,
    record: (bytes: number, scope: "runtime" | "mcp" = "runtime") =>
      recordTransfer({ scope, bytes }, dependencies, memo),
    advance: (ms: number) => {
      now = new Date(Date.parse(now) + ms).toISOString();
    },
  };
}

describe("recordTransfer", () => {
  it("adds by day and answers the month's total", async () => {
    const h = harness();
    await h.record(100);
    const outcome = await h.record(50);
    expect(outcome.monthBytes).toBe(150);
    expect(await h.store.readDays("2026-12", "runtime")).toEqual([
      { day: "2026-12-20", bytes: 150, requests: 2 },
    ]);
  });

  it("alerts once at 70 % and once at 90 %", async () => {
    const h = harness();
    expect((await h.record(3.4 * GB)).alerts).toEqual([]);
    expect((await h.record(0.2 * GB)).alerts).toEqual([
      { thresholdPct: 70, status: "sent" },
    ]);
    expect((await h.record(0.1 * GB)).alerts).toEqual([]);
    expect((await h.record(0.9 * GB)).alerts).toEqual([
      { thresholdPct: 90, status: "sent" },
    ]);
    expect(h.sent).toHaveLength(2);
    expect(h.sent[1]).toContain("90 %");
  });

  it("does not ask again in the same process once sent", async () => {
    const h = harness();
    await h.record(4 * GB);
    const claimsBefore = h.store.alerts.size;
    h.advance(TRANSFER_ALERT_RETRY_MS * 3);
    expect((await h.record(1)).alerts).toEqual([]);
    expect(h.store.alerts.size).toBe(claimsBefore);
  });

  it("a second process does not repeat a sent alert", async () => {
    const h = harness();
    await h.record(4 * GB);
    h.memo.clear();
    h.advance(TRANSFER_ALERT_RETRY_MS * 2);
    expect((await h.record(1)).alerts).toEqual([]);
    expect(h.sent).toHaveLength(1);
  });

  it("retries a failed alert after an hour, not before", async () => {
    const h = harness({ send: "fail" });
    expect((await h.record(4 * GB)).alerts).toEqual([
      { thresholdPct: 70, status: "failed" },
    ]);
    expect(h.store.alerts.get("2026-12:70")?.failure).toBe("http_502");
    h.memo.clear();
    h.advance(60_000);
    expect((await h.record(1)).alerts).toEqual([]);
    h.advance(TRANSFER_ALERT_RETRY_MS);
    expect((await h.record(1)).alerts).toEqual([
      { thresholdPct: 70, status: "failed" },
    ]);
  });

  it("records an alert without a bot as unconfigured", async () => {
    const h = harness({ send: "none" });
    expect((await h.record(4.6 * GB)).alerts).toEqual([
      { thresholdPct: 70, status: "unconfigured" },
      { thresholdPct: 90, status: "unconfigured" },
    ]);
  });

  it("never alerts on the MCP's share", async () => {
    const h = harness();
    expect((await h.record(4.6 * GB, "mcp")).alerts).toEqual([]);
    expect(h.sent).toEqual([]);
  });

  it("starts a new month from zero", async () => {
    const h = harness();
    await h.record(4 * GB);
    h.advance(12 * 86_400_000);
    const outcome = await h.record(10);
    expect(outcome.monthBytes).toBe(10);
  });
});
