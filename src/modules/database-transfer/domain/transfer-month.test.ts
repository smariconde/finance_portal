import { describe, expect, it } from "vitest";

import {
  FREE_PLAN_MONTHLY_TRANSFER_BYTES,
  readTransferMonth,
  thresholdsReached,
  transferAlertMessage,
  transferDayOf,
  transferMonthOf,
} from "./transfer-month";

describe("database-transfer-month-1.0.0", () => {
  it("dates by UTC, not by Buenos Aires", () => {
    expect(transferMonthOf("2026-12-31T23:30:00-03:00")).toBe("2027-01");
    expect(transferDayOf("2026-12-18T22:00:00-03:00")).toBe("2026-12-19");
  });

  it("fills the days without readings with zero and projects at the month's pace", () => {
    const reading = readTransferMonth({
      now: "2026-12-03T00:00:00.000Z",
      days: [
        { day: "2026-12-01", bytes: 100_000_000, requests: 40 },
        { day: "2026-12-02", bytes: 50_000_000, requests: 20 },
        { day: "2026-11-30", bytes: 999_000_000, requests: 1 },
      ],
      firstCountedDay: "2026-11-30",
    });
    expect(reading.month).toBe("2026-12");
    expect(reading.daysInMonth).toBe(31);
    expect(reading.days.map((day) => day.day)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(reading.days[2]).toEqual({
      day: "2026-12-03",
      bytes: 0,
      requests: 0,
    });
    expect(reading.usedBytes).toBe(150_000_000);
    expect(reading.usedPct).toBe(3);
    expect(reading.projectedBytes).toBe(2_325_000_000);
    expect(reading.projectedPct).toBe(46.5);
  });

  it("does not project in the month's first six hours", () => {
    const reading = readTransferMonth({
      now: "2027-01-01T05:59:00.000Z",
      days: [{ day: "2027-01-01", bytes: 20_000_000, requests: 3 }],
      firstCountedDay: "2026-12-18",
    });
    expect(reading.projectedBytes).toBeNull();
    expect(reading.projectedPct).toBeNull();
    expect(reading.usedBytes).toBe(20_000_000);
  });

  it("knows February's length", () => {
    expect(
      readTransferMonth({
        now: "2027-02-10T00:00:00Z",
        days: [],
        firstCountedDay: null,
      }).daysInMonth,
    ).toBe(28);
    expect(
      readTransferMonth({
        now: "2028-02-10T00:00:00Z",
        days: [],
        firstCountedDay: null,
      }).daysInMonth,
    ).toBe(29);
  });

  it("does not read days before the counter as zero and paces from its first day", () => {
    const reading = readTransferMonth({
      now: "2026-12-20T00:00:00.000Z",
      days: [
        { day: "2026-12-18", bytes: 100_000_000, requests: 9 },
        { day: "2026-12-19", bytes: 100_000_000, requests: 9 },
      ],
      firstCountedDay: "2026-12-18",
    });
    expect(reading.countedFrom).toBe("2026-12-18");
    expect(reading.wholeMonth).toBe(false);
    expect(reading.days[16]).toEqual({
      day: "2026-12-17",
      bytes: null,
      requests: null,
    });
    expect(reading.days[18]).toEqual({
      day: "2026-12-19",
      bytes: 100_000_000,
      requests: 9,
    });
    expect(reading.elapsedDays).toBe(2);
    expect(reading.projectedBytes).toBe(3_100_000_000);
  });

  it("without a counter yet counts from today", () => {
    const reading = readTransferMonth({
      now: "2026-12-20T12:00:00.000Z",
      days: [],
      firstCountedDay: null,
    });
    expect(reading.countedFrom).toBe("2026-12-20");
    expect(reading.days.filter((day) => day.bytes === null)).toHaveLength(19);
    expect(reading.usedBytes).toBe(0);
  });

  it("reaches 70 and 90 at their exact edge", () => {
    expect(thresholdsReached(0)).toEqual([]);
    expect(
      thresholdsReached(FREE_PLAN_MONTHLY_TRANSFER_BYTES * 0.7 - 1),
    ).toEqual([]);
    expect(thresholdsReached(FREE_PLAN_MONTHLY_TRANSFER_BYTES * 0.7)).toEqual([
      70,
    ]);
    expect(thresholdsReached(FREE_PLAN_MONTHLY_TRANSFER_BYTES * 0.9)).toEqual([
      70, 90,
    ]);
    expect(thresholdsReached(FREE_PLAN_MONTHLY_TRANSFER_BYTES * 2)).toEqual([
      70, 90,
    ]);
  });

  it("writes the figure and the limit in the alert", () => {
    const text = transferAlertMessage({
      threshold: 90,
      month: "2026-12",
      monthBytes: 4_512_000_000,
    });
    expect(text).toContain("90 %");
    expect(text).toContain("4,51 de 5,00 GB en 2026-12");
    expect(text).toContain("suspende");
  });
});
