import { describe, expect, it } from "vitest";

import { selectConsensusRevenue } from "./consensus-revenue-path";
import {
  deriveGrowthTrajectory,
  nearTermGrowthOf,
} from "./derived-growth-trajectory";

const history = [
  { fiscalYearEnd: "2026-09-03", value: "133188" },
  { fiscalYearEnd: "2025-09-04", value: "37378" },
  { fiscalYearEnd: "2024-09-05", value: "25111" },
  { fiscalYearEnd: "2023-09-07", value: "15540" },
];

describe("derived growth trajectory", () => {
  it("caps MU's extraordinary three-year CAGR at 30%", () => {
    const result = deriveGrowthTrajectory(history, "0.04");
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.trajectory.initialRevenueGrowth).toBe("0.3");
    expect(Number(result.trajectory.threeYearCagr)).toBeGreaterThan(1);
    expect(result.trajectory.explicitYears).toBe(10);
    expect(result.trajectory.highGrowthYears).toBe(3);
    expect(result.trajectory.marginConvergenceYears).toBe(5);
  });

  it("uses the CAGR when it is below the cap", () => {
    const result = deriveGrowthTrajectory(
      history.map((item, index) => ({
        ...item,
        value: String(1000 / 1.1 ** index),
      })),
      "0.02",
    );
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(Number(result.trajectory.initialRevenueGrowth)).toBeCloseTo(0.1);
  });

  it.each([
    [history.slice(0, 3), "revenue_history_insufficient"],
    [
      history.map((item, index) =>
        index === 2 ? { ...item, value: "0" } : item,
      ),
      "revenue_history_non_positive",
    ],
    [
      history.map((item, index) =>
        index === 2 ? { ...item, value: "-1" } : item,
      ),
      "revenue_history_non_positive",
    ],
    [
      history.map((item, index) =>
        index === 2 ? { ...item, value: "NaN" } : item,
      ),
      "revenue_history_non_positive",
    ],
    [
      history.map((item, index) =>
        index === 2 ? { ...item, fiscalYearEnd: "2022-09-05" } : item,
      ),
      "revenue_history_discontinuous",
    ],
  ] as const)("refuses unusable revenue history %#", (values, reason) => {
    expect(deriveGrowthTrajectory(values, "0.02")).toEqual({
      status: "unavailable",
      reason,
    });
  });

  it("refuses a declining CAGR below terminal growth", () => {
    const falling = history.map((item, index) => ({
      ...item,
      value: String(100 / 1.1 ** (3 - index)),
    }));
    expect(deriveGrowthTrajectory(falling, "0.02")).toEqual({
      status: "unavailable",
      reason: "growth_below_terminal",
    });
  });

  it.each(["-0.01", "1.01", "Infinity"])(
    "refuses invalid terminal growth %s",
    (terminal) => {
      expect(deriveGrowthTrajectory(history, terminal)).toEqual({
        status: "unavailable",
        reason: "terminal_growth_invalid",
      });
    },
  );

  describe("2.0.0: the analyst consensus (F6-59)", () => {
    const flat = [
      { fiscalYearEnd: "2025-12-31", value: "309064000000" },
      { fiscalYearEnd: "2024-12-31", value: "290403000000" },
      { fiscalYearEnd: "2023-12-31", value: "232261000000" },
      { fiscalYearEnd: "2022-12-31", value: "176954000000" },
    ];
    const consensusOf = (fy1: string, fy2: string, currency = "DKK") =>
      selectConsensusRevenue({
        years: [
          ["2026-12-31", fy1],
          ["2027-12-31", fy2],
        ].map(([periodEnd, revenue]) => ({
          periodEnd: periodEnd!,
          revenueAverage: revenue!,
          revenueLow: revenue!,
          revenueHigh: revenue!,
          analystCount: 29,
          availableAt: "2026-12-28T20:00:00.000Z",
        })),
        capturedAt: "2026-12-28T20:00:00.000Z",
        historyEnd: "2025-12-31",
        baseAsOf: "2025-12-31",
        asOf: "2026-12-24",
        currency: "DKK",
        consensusCurrency: currency,
      });

    it("takes years 1 and 2 from the consensus even below the terminal rate", () => {
      const result = deriveGrowthTrajectory(
        flat,
        "0.03093",
        consensusOf("311455960230", "316769839230"),
      );
      if (result.status !== "ready") throw new Error(result.reason);
      const { trajectory } = result;
      expect(trajectory.version).toBe("derived-growth-trajectory-2.0.0");
      const [first, second] = nearTermGrowthOf(trajectory)!;
      expect(Number(first)).toBeCloseTo(311455960230 / 309064000000 - 1, 10);
      expect(Number(second)).toBeCloseTo(316769839230 / 311455960230 - 1, 10);
      expect(trajectory.initialRevenueGrowth).toBe(second);
      expect(Number(trajectory.threeYearCagr)).toBeCloseTo(0.2043, 4);
    });

    it("caps only the extrapolated year at 30%", () => {
      const result = deriveGrowthTrajectory(
        flat,
        "0.03",
        consensusOf("618128000000", "1236256000000"),
      );
      if (result.status !== "ready") throw new Error(result.reason);
      expect(nearTermGrowthOf(result.trajectory)!.map(Number)).toEqual([1, 1]);
      expect(result.trajectory.initialRevenueGrowth).toBe("0.3");
    });

    it("keeps the 1.0.0 numbers and names why without a usable consensus", () => {
      const before = deriveGrowthTrajectory(flat, "0.03");
      const after = deriveGrowthTrajectory(
        flat,
        "0.03",
        consensusOf("311455960230", "316769839230", "USD"),
      );
      if (before.status !== "ready" || after.status !== "ready")
        throw new Error("not ready");
      expect(after.trajectory).toEqual({
        ...before.trajectory,
        version: "derived-growth-trajectory-2.0.0",
        nearTermGrowth: null,
        consensus: expect.objectContaining({
          status: "not_used",
          reason: "currency_mismatch",
        }),
      });
      expect(nearTermGrowthOf(before.trajectory)).toBeNull();
    });
  });
});
