import { describe, expect, it } from "vitest";

import { readTransferMonth } from "@/modules/database-transfer/domain/transfer-month";

import {
  dayScale,
  formatBytes,
  meterPct,
  transferPaceOf,
} from "./transfer-view";

const reading = (now: string, bytesPerDay: number) =>
  readTransferMonth({
    now,
    days: Array.from({ length: 31 }, (_, index) => ({
      day: `2026-12-${String(index + 1).padStart(2, "0")}`,
      bytes: bytesPerDay,
      requests: 1,
    })),
    firstCountedDay: "2026-11-01",
  });

describe("transfer-view", () => {
  it("reads the pace against target and limit", () => {
    expect(transferPaceOf(reading("2026-12-01T03:00:00Z", 1e9))).toBe("early");
    expect(transferPaceOf(reading("2026-12-11T00:00:00Z", 100e6))).toBe(
      "within_target",
    );
    expect(transferPaceOf(reading("2026-12-11T00:00:00Z", 140e6))).toBe(
      "over_target",
    );
    expect(transferPaceOf(reading("2026-12-11T00:00:00Z", 200e6))).toBe(
      "over_limit",
    );
    expect(transferPaceOf(reading("2026-12-31T00:00:00Z", 170e6))).toBe(
      "over_limit",
    );
  });

  it("clamps the meter and scales days to fit the limit's pace", () => {
    expect(meterPct(6e9, 5e9)).toBe(100);
    expect(meterPct(-1, 5e9)).toBe(0);
    const scale = dayScale(reading("2026-12-05T00:00:00Z", 10e6));
    expect(scale.maxBytes).toBeCloseTo(5e9 / 31);
    expect(scale.targetPerDay).toBeCloseTo(3.5e9 / 31);
    expect(dayScale(reading("2026-12-05T00:00:00Z", 400e6)).maxBytes).toBe(
      400e6,
    );
  });

  it("writes bytes in decimal units like Neon", () => {
    expect(formatBytes(0)).toBe("0,0 MB");
    expect(formatBytes(7_700_000)).toBe("7,7 MB");
    expect(formatBytes(114_000_000)).toBe("114 MB");
    expect(formatBytes(3_456_000_000)).toBe("3,46 GB");
  });
});
