import { DERIVED_HOLD_YEARS, fade } from "./derived-assumptions";
import { formatDecimal, parseDecimal, ZERO, type Dec } from "./decimal-policy";
import { computeFcff, type FcffComputation } from "./fcff";
import {
  hasDerivedGrowthShape,
  MARKET_IMPLIED_DRIVERS,
  marketImpliedBounds,
  withGrowth,
  type MarketImpliedDriver,
} from "./market-implied";
import { isValuationPolicyError } from "./valuation-error";
import type { ValuationInput } from "./valuation-input";
import type { ValuationRun } from "./valuation-run";

/**
 * Simular una corrida guardada (`driver-scenario-1.0.0`, `F14-04`,
 * [ADR 0091](../../../../docs/architecture/adr/0091-owner-assistant-mcp-engine.md)).
 *
 * Los mismos cuatro drivers del DCF inverso (`market-implied-1.1.0`), con su
 * misma aplicación y su mismo intervalo, pero combinables: el owner (o su
 * asistente) elige qué mover y el motor `computeFcff` hace la cuenta. Como
 * el DCF inverso, **no es una corrida**: no pasa por los policy checks, no se
 * registra y no tiene hash. Sin cambios devuelve exactamente el valor
 * guardado; si el motor de hoy no lo reproduce, la corrida no se simula.
 *
 * - `revenue_growth`: una tasa para los años 1–5 que converge al `g` terminal
 *   con la regla derivada. Sólo para corridas con esa forma.
 * - `ebit_margin`: el margen de todos los años y del terminal.
 * - `terminal_return_on_capital`: el ROIC terminal.
 * - `discount_rate`: una sola tasa para los años y el terminal.
 */
export const DRIVER_SCENARIO_VERSION = "driver-scenario-1.0.0";

/**
 * Cuánto mueve cada driver el valor (`driver-sensitivity-1.0.0`): el valor
 * por acción con el driver un paso declarado abajo y arriba de lo que la
 * corrida supuso, uno a la vez. El crecimiento se corre en paralelo —los
 * cinco primeros años, y el resto converge desde el quinto nuevo—, así una
 * corrida con consenso en los años 1–2 conserva su forma.
 */
export const DRIVER_SENSITIVITY_VERSION = "driver-sensitivity-1.0.0";

export const VALUATION_DRIVERS = MARKET_IMPLIED_DRIVERS;
export type ValuationDriver = MarketImpliedDriver;

export type DriverChanges = Readonly<Partial<Record<ValuationDriver, string>>>;

/** Lo que una corrida no permite simular. */
export type NotSimulable =
  | "run_rejected"
  /** El motor de hoy no reproduce el valor guardado con los supuestos guardados. */
  | "replay_mismatch";

export type DriverRefusal =
  | {
      readonly kind: "out_of_range";
      readonly driver: ValuationDriver;
      readonly value: string;
      readonly lower: string;
      readonly upper: string;
    }
  | {
      readonly kind: "growth_shape_unsupported";
      readonly driver: "revenue_growth";
    };

export type DriverScenarioResult =
  | {
      readonly status: "computed";
      readonly valuePerShare: string;
      readonly enterpriseValue: string;
      readonly equityValue: string;
      readonly terminalValueShare: string | null;
    }
  /** El motor no define el valor con esos supuestos (p. ej. tasa ≤ g). */
  | {
      readonly status: "rejected";
      readonly code: string;
      readonly message: string;
    };

/** La corrida se puede simular: el motor reproduce su valor guardado. */
export function simulableInput(
  run: Pick<ValuationRun, "status" | "input" | "result">,
): ValuationInput | NotSimulable {
  if (run.status === "rejected" || run.result === null) return "run_rejected";
  try {
    return computeFcff(run.input).valuePerShare === run.result.valuePerShare
      ? run.input
      : "replay_mismatch";
  } catch (error) {
    if (isValuationPolicyError(error)) return "replay_mismatch";
    throw error;
  }
}

/** El intervalo de un driver para esta corrida, en texto. */
export function driverRange(
  driver: ValuationDriver,
  input: ValuationInput,
): { readonly lower: string; readonly upper: string } {
  const { lower, upper } = marketImpliedBounds(driver, input);
  return {
    lower: formatDecimal(lower, "bounds.lower"),
    upper: formatDecimal(upper, "bounds.upper"),
  };
}

/** Lo que la corrida supuso para cada driver. */
export function runDriverValues(
  input: ValuationInput,
): Readonly<Record<ValuationDriver, string>> {
  return {
    revenue_growth: input.periods[0]!.revenueGrowth,
    ebit_margin: input.terminal.ebitMargin,
    terminal_return_on_capital: input.terminal.returnOnCapital,
    discount_rate: input.periods[0]!.wacc,
  };
}

/** Los cambios fuera de su intervalo o que la corrida no admite. */
export function refusedChanges(
  input: ValuationInput,
  changes: DriverChanges,
): DriverRefusal[] {
  return VALUATION_DRIVERS.flatMap((driver): DriverRefusal[] => {
    const text = changes[driver];
    if (text === undefined) return [];
    if (driver === "revenue_growth" && !hasDerivedGrowthShape(input))
      return [{ kind: "growth_shape_unsupported", driver }];
    const value = parseDecimal(text, driver);
    const { lower, upper } = marketImpliedBounds(driver, input);
    return value.lessThan(lower) || value.greaterThan(upper)
      ? [
          {
            kind: "out_of_range",
            driver,
            value: text,
            lower: formatDecimal(lower, "bounds.lower"),
            upper: formatDecimal(upper, "bounds.upper"),
          },
        ]
      : [];
  });
}

function withMargin(input: ValuationInput, margin: string): ValuationInput {
  return {
    ...input,
    periods: input.periods.map((period) => ({
      ...period,
      ebitMargin: margin,
    })),
    terminal: { ...input.terminal, ebitMargin: margin },
  };
}

function withReturnOnCapital(
  input: ValuationInput,
  roic: string,
): ValuationInput {
  return { ...input, terminal: { ...input.terminal, returnOnCapital: roic } };
}

/** Los cinco primeros años corridos en `delta`; el resto converge desde el quinto. */
function shiftGrowth(input: ValuationInput, delta: Dec): ValuationInput {
  const terminal = parseDecimal(input.terminal.growth, "terminal.growth");
  const held = parseDecimal(
    input.periods[DERIVED_HOLD_YEARS - 1]!.revenueGrowth,
    "growth",
  ).plus(delta);
  return {
    ...input,
    periods: input.periods.map((period, index) => ({
      ...period,
      revenueGrowth: formatDecimal(
        index < DERIVED_HOLD_YEARS
          ? parseDecimal(period.revenueGrowth, "growth").plus(delta)
          : fade(held, terminal, index + 1),
        `periods.${index}.revenueGrowth`,
      ),
    })),
  };
}

function compute(
  input: ValuationInput,
  discountRate: string | undefined,
): DriverScenarioResult {
  let computation: FcffComputation;
  try {
    computation = computeFcff(
      input,
      discountRate === undefined ? {} : { wacc: discountRate },
    );
  } catch (error) {
    if (!isValuationPolicyError(error)) throw error;
    return { status: "rejected", code: error.code, message: error.message };
  }
  return {
    status: "computed",
    valuePerShare: computation.valuePerShare,
    enterpriseValue: computation.enterpriseValue,
    equityValue: computation.equityValue,
    terminalValueShare: computation.terminalValueShare,
  };
}

/**
 * Un escenario: los drivers pedidos sobre la corrida y lo demás igual. Los
 * cambios tienen que haber pasado `refusedChanges`.
 */
export function simulateDrivers(
  input: ValuationInput,
  changes: DriverChanges,
): DriverScenarioResult {
  let scenario = input;
  if (changes.revenue_growth !== undefined)
    scenario = withGrowth(
      scenario,
      parseDecimal(changes.revenue_growth, "revenue_growth"),
    );
  if (changes.ebit_margin !== undefined)
    scenario = withMargin(scenario, changes.ebit_margin);
  if (changes.terminal_return_on_capital !== undefined)
    scenario = withReturnOnCapital(
      scenario,
      changes.terminal_return_on_capital,
    );
  return compute(scenario, changes.discount_rate);
}

/** El paso de cada driver en la sensibilidad, en fracción. */
export const DRIVER_SENSITIVITY_STEPS: Readonly<
  Record<ValuationDriver, string>
> = {
  revenue_growth: "0.01",
  ebit_margin: "0.01",
  terminal_return_on_capital: "0.02",
  discount_rate: "0.005",
};

export type DriverSensitivity = {
  readonly driver: ValuationDriver;
  readonly runValue: string;
  readonly step: string;
  /** El valor con el driver un paso abajo; `null` con su motivo. */
  readonly down: DriverSensitivityPoint;
  readonly up: DriverSensitivityPoint;
};

export type DriverSensitivityPoint =
  | { readonly status: "computed"; readonly valuePerShare: string }
  | {
      readonly status: "unavailable";
      readonly reason:
        "growth_shape_unsupported" | "outside_bounds" | "engine_rejected";
    };

function sensitivityPoint(
  driver: ValuationDriver,
  input: ValuationInput,
  delta: Dec,
): DriverSensitivityPoint {
  const run = parseDecimal(runDriverValues(input)[driver], driver);
  const moved = run.plus(delta);
  const { lower, upper } = marketImpliedBounds(driver, input);
  if (driver !== "revenue_growth" && (moved.lt(lower) || moved.gt(upper)))
    return { status: "unavailable", reason: "outside_bounds" };
  const text = formatDecimal(moved, driver);
  const result =
    driver === "revenue_growth"
      ? compute(shiftGrowth(input, delta), undefined)
      : simulateDrivers(input, { [driver]: text });
  return result.status === "computed"
    ? { status: "computed", valuePerShare: result.valuePerShare }
    : { status: "unavailable", reason: "engine_rejected" };
}

/** Cuánto mueve el valor cada driver, de a uno, un paso a cada lado. */
export function driverSensitivity(
  input: ValuationInput,
): readonly DriverSensitivity[] {
  return VALUATION_DRIVERS.map((driver) => {
    const step = DRIVER_SENSITIVITY_STEPS[driver];
    const runValue = runDriverValues(input)[driver];
    if (driver === "revenue_growth" && !hasDerivedGrowthShape(input)) {
      const unavailable = {
        status: "unavailable",
        reason: "growth_shape_unsupported",
      } as const;
      return { driver, runValue, step, down: unavailable, up: unavailable };
    }
    const delta = parseDecimal(step, "step");
    return {
      driver,
      runValue,
      step,
      down: sensitivityPoint(driver, input, ZERO.minus(delta)),
      up: sensitivityPoint(driver, input, delta),
    };
  });
}
