import { describe, expect, it } from "vitest";

import type { LocationRefreshStatus } from "./listing-location-refresh";
import {
  locateThenEvaluate,
  locationSettled,
  MAX_LOCATION_PASSES,
  requestLocatedEvaluation,
  type LocationStep,
} from "./located-evaluation";
import type { EvaluationStatus } from "./real-estate-evaluation-job";

const running: LocationRefreshStatus = {
  state: "running",
  pending: 3,
  done: 1,
};
const quotaOut: LocationRefreshStatus = {
  state: "blocked",
  reason: "daily_budget_exhausted",
  label: "Valor de la tierra",
  resumesAt: "2026-12-20T00:00:00.000Z",
  pending: 354,
  done: 0,
};

function harness(steps: readonly LocationStep[]) {
  const calls: string[] = [];
  let index = 0;
  return {
    calls,
    ensureLocation: async (): Promise<LocationStep> => {
      calls.push("ensure");
      const step = steps[Math.min(index, steps.length - 1)]!;
      index += 1;
      return step;
    },
    runLocation: async () => {
      calls.push("run");
    },
    evaluate: async (trigger: string): Promise<EvaluationStatus> => {
      calls.push(`evaluate:${trigger}`);
      return { state: "running" };
    },
  };
}

describe("locationSettled", () => {
  it("is settled when nothing is left to ask or what is left already failed", () => {
    expect(locationSettled({ state: "fresh" })).toBe(true);
    expect(
      locationSettled({ state: "failed", failed: 2, labels: ["Parcelas"] }),
    ).toBe(true);
    expect(locationSettled(running)).toBe(false);
    expect(locationSettled(quotaOut)).toBe(false);
  });
});

describe("requestLocatedEvaluation", () => {
  it("evaluates at once when the location is current", async () => {
    const h = harness([{ status: { state: "fresh" }, runWorker: false }]);
    const result = await requestLocatedEvaluation("sweep_end", h);
    expect(result).toEqual({
      status: { state: "running" },
      startWorker: false,
    });
    expect(h.calls).toEqual(["ensure", "evaluate:sweep_end"]);
  });

  it("waits and asks for the worker while locations are pending", async () => {
    const h = harness([{ status: running, runWorker: true }]);
    const result = await requestLocatedEvaluation("sweep_end", h);
    expect(result).toEqual({
      status: { state: "waiting_locations", blocked: false, resumesAt: null },
      startWorker: true,
    });
    expect(h.calls).toEqual(["ensure"]);
  });

  it("names when the quota returns and starts nothing", async () => {
    const h = harness([{ status: quotaOut, runWorker: false }]);
    const result = await requestLocatedEvaluation("surface_open", h);
    expect(result).toEqual({
      status: {
        state: "waiting_locations",
        blocked: true,
        resumesAt: "2026-12-20T00:00:00.000Z",
      },
      startWorker: false,
    });
  });
});

describe("locateThenEvaluate", () => {
  it("locates in passes and evaluates with its trigger once settled", async () => {
    const h = harness([
      { status: running, runWorker: true },
      { status: { state: "fresh" }, runWorker: false },
    ]);
    const status = await locateThenEvaluate("sweep_end", h);
    expect(status).toEqual({ state: "running" });
    expect(h.calls).toEqual([
      "run",
      "ensure",
      "run",
      "ensure",
      "evaluate:sweep_end",
    ]);
  });

  it("evaluates when what is left already failed", async () => {
    const h = harness([
      {
        status: { state: "failed", failed: 1, labels: ["Parcelas"] },
        runWorker: false,
      },
    ]);
    expect(await locateThenEvaluate("surface_open", h)).toEqual({
      state: "running",
    });
  });

  it("stops without evaluating when a location source runs out of quota", async () => {
    const h = harness([{ status: quotaOut, runWorker: false }]);
    const status = await locateThenEvaluate("sweep_end", h);
    expect(status).toEqual({
      state: "waiting_locations",
      blocked: true,
      resumesAt: "2026-12-20T00:00:00.000Z",
    });
    expect(h.calls).not.toContain("evaluate:sweep_end");
  });

  it("gives up after its passes without evaluating", async () => {
    const h = harness([{ status: running, runWorker: true }]);
    const status = await locateThenEvaluate("sweep_end", h);
    expect(status).toEqual({
      state: "waiting_locations",
      blocked: false,
      resumesAt: null,
    });
    expect(h.calls.filter((call) => call === "run")).toHaveLength(
      MAX_LOCATION_PASSES,
    );
    expect(h.calls).not.toContain("evaluate:sweep_end");
  });
});
