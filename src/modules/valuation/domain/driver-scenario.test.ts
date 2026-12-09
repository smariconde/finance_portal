import { describe, expect, it } from "vitest";

import { DEMO_VALUATION_INPUT } from "../infrastructure/demo-valuation-fixtures";
import {
  deriveAssumptions,
  DERIVED_ASSUMPTIONS_VERSION,
  type DerivedAssumptions,
} from "./derived-assumptions";
import {
  driverRange,
  driverSensitivity,
  refusedChanges,
  simulableInput,
  simulateDrivers,
} from "./driver-scenario";
import { computeFcff } from "./fcff";
import { marketImpliedExpectations } from "./market-implied";
import type { ValuationInput } from "./valuation-input";

const base = DEMO_VALUATION_INPUT;
const baseYear = base.baseRevenue.asOf;

const HISTORY: DerivedAssumptions = {
  version: DERIVED_ASSUMPTIONS_VERSION,
  revenueHistory: [
    { fiscalYearEnd: baseYear, value: base.baseRevenue.value },
    {
      fiscalYearEnd: "2023-12-31",
      value: "87272727.27272727272727272727272727",
    },
    {
      fiscalYearEnd: "2022-12-31",
      value: "79338842.97520661157024793388429752",
    },
  ],
};

function derivedInput(): ValuationInput {
  const result = deriveAssumptions({
    derivation: HISTORY,
    baseFiscalYearEnd: baseYear,
    normalization: base.normalization,
    costOfCapital: base.costOfCapital,
  });
  if (result.status !== "derived") throw new Error(result.reason);
  return {
    ...base,
    periods: [...result.periods],
    terminal: result.terminal,
    sensitivity: result.sensitivity,
    scenarios: null,
    derivedAssumptions: HISTORY,
  };
}

const input = derivedInput();
const stored = computeFcff(input);
const run = {
  status: "computed" as const,
  input,
  result: { valuePerShare: stored.valuePerShare } as never,
};

describe("driver-scenario-1.0.0", () => {
  it("returns exactly the stored value with no changes", () => {
    expect(simulableInput(run)).toBe(input);
    expect(simulateDrivers(input, {})).toEqual({
      status: "computed",
      valuePerShare: stored.valuePerShare,
      enterpriseValue: stored.enterpriseValue,
      equityValue: stored.equityValue,
      terminalValueShare: stored.terminalValueShare,
    });
  });

  it("refuses a run the engine no longer reproduces, or a rejected one", () => {
    expect(
      simulableInput({
        ...run,
        result: { valuePerShare: "1.23" } as never,
      }),
    ).toBe("replay_mismatch");
    expect(simulableInput({ ...run, status: "rejected", result: null })).toBe(
      "run_rejected",
    );
  });

  it("sets the margin of every year and the terminal", () => {
    const flat: ValuationInput = {
      ...input,
      periods: input.periods.map((period) => ({
        ...period,
        ebitMargin: "0.25",
      })),
      terminal: { ...input.terminal, ebitMargin: "0.25" },
    };
    const result = simulateDrivers(input, { ebit_margin: "0.25" });
    expect(result.status === "computed" && result.valuePerShare).toBe(
      computeFcff(flat).valuePerShare,
    );
  });

  it("uses one discount rate for every year and the terminal", () => {
    const result = simulateDrivers(input, { discount_rate: "0.11" });
    expect(result.status === "computed" && result.valuePerShare).toBe(
      computeFcff(input, { wacc: "0.11" }).valuePerShare,
    );
  });

  it("lands on the price at the market-implied driver", () => {
    const price = "60";
    const implied = marketImpliedExpectations({
      run: { input },
      comparison: {
        status: "compared",
        price: { close: price },
      } as never,
    });
    if (implied.status !== "computed") throw new Error("not computed");
    for (const reading of implied.readings) {
      if (reading.status !== "solved") continue;
      const result = simulateDrivers(input, {
        [reading.driver]: reading.implied,
      });
      expect(
        result.status === "computed" && Number(result.valuePerShare),
      ).toBeCloseTo(Number(price), 2);
    }
  });

  it("combines drivers", () => {
    const one = simulateDrivers(input, { ebit_margin: "0.3" });
    const both = simulateDrivers(input, {
      ebit_margin: "0.3",
      discount_rate: "0.12",
    });
    expect(one.status).toBe("computed");
    expect(both.status).toBe("computed");
    expect(
      Number((both as { valuePerShare: string }).valuePerShare),
    ).toBeLessThan(Number((one as { valuePerShare: string }).valuePerShare));
  });

  it("refuses a value outside the declared range by name", () => {
    expect(refusedChanges(input, { ebit_margin: "25" })).toEqual([
      {
        kind: "out_of_range",
        driver: "ebit_margin",
        value: "25",
        ...driverRange("ebit_margin", input),
      },
    ]);
    const floor = driverRange("discount_rate", input).lower;
    expect(refusedChanges(input, { discount_rate: floor })).toEqual([]);
    expect(refusedChanges(input, { discount_rate: "0" })[0]?.kind).toBe(
      "out_of_range",
    );
  });

  it("refuses growth on a run without the derived shape", () => {
    const handWritten: ValuationInput = {
      ...input,
      derivedAssumptions: undefined,
    };
    expect(refusedChanges(handWritten, { revenue_growth: "0.1" })).toEqual([
      { kind: "growth_shape_unsupported", driver: "revenue_growth" },
    ]);
  });

  it("measures each driver one step to each side, in the expected direction", () => {
    const readings = driverSensitivity(input);
    expect(readings.map(({ driver }) => driver)).toEqual([
      "revenue_growth",
      "ebit_margin",
      "terminal_return_on_capital",
      "discount_rate",
    ]);
    const value = (point: (typeof readings)[number]["up"]) =>
      point.status === "computed" ? Number(point.valuePerShare) : NaN;
    const [growth, margin, roic, rate] = readings;
    expect(value(margin!.up)).toBeGreaterThan(value(margin!.down));
    expect(value(rate!.up)).toBeLessThan(value(rate!.down));
    expect(value(roic!.up)).toBeGreaterThan(value(roic!.down));
    expect(growth!.down.status).toBe("computed");
    // La forma se conserva: el paso cero sería el valor guardado.
    expect(
      Number.isFinite(value(growth!.up)) &&
        value(growth!.up) !== value(growth!.down),
    ).toBe(true);
  });
});
