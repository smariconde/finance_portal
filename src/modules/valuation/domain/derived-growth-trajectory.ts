import { z } from "zod";

import {
  calendarDaysBetween,
  subtractCalendarYears,
} from "@/modules/temporal/domain/calendar-date";
import { calendarDateSchema } from "@/modules/temporal/domain/temporal-version";

import {
  engineDecimalSchema,
  formatDecimal,
  ONE,
  parseDecimal,
  ZERO,
} from "./decimal-policy";

import {
  consensusRevenueGrowth,
  consensusRevenueSchema,
  type ConsensusRevenue,
} from "./consensus-revenue-path";

/** Screening rule approved for F6-21; the four observations span three years. */
export const DERIVED_GROWTH_TRAJECTORY_VERSION =
  "derived-growth-trajectory-1.0.0";
/**
 * `2.0.0` (`F6-59`, decisión del owner del 2026-12-28 con NVO medida): años 1
 * y 2 desde el nivel de ventas del consenso, como `fcff_base` desde `F6-39`; el
 * tercero sostiene la tasa del segundo —con el techo del 30 %, porque ya es una
 * extrapolación— y del cuarto al décimo converge al terminal. `1.0.0` repetía
 * tres años el compuesto pasado aunque la empresa ya hubiera frenado: NVO, 20,4 %
 * contra 6,4 % del último año y 0,8 % de consenso. Una tasa menor que la
 * terminal es válida acá, porque la publica una fuente. Sin un consenso que
 * sirva es `1.0.0` en todo y nombra por qué.
 */
export const CONSENSUS_GROWTH_TRAJECTORY_VERSION =
  "derived-growth-trajectory-2.0.0";
export const GROWTH_EXPLICIT_YEARS = 10;
export const GROWTH_HIGH_YEARS = 3;
export const GROWTH_MARGIN_CONVERGENCE_YEARS = 5;

export const growthRevenueHistorySchema = z
  .array(
    z.object({
      fiscalYearEnd: calendarDateSchema,
      value: engineDecimalSchema,
    }),
  )
  .length(4);

const trajectoryFields = {
  revenueHistory: growthRevenueHistorySchema,
  terminalGrowth: engineDecimalSchema,
  threeYearCagr: engineDecimalSchema,
  initialRevenueGrowth: engineDecimalSchema,
  explicitYears: z.literal(GROWTH_EXPLICIT_YEARS),
  highGrowthYears: z.literal(GROWTH_HIGH_YEARS),
  marginConvergenceYears: z.literal(GROWTH_MARGIN_CONVERGENCE_YEARS),
};

export const derivedGrowthTrajectorySchema = z.discriminatedUnion("version", [
  z.object({
    version: z.literal(DERIVED_GROWTH_TRAJECTORY_VERSION),
    ...trajectoryFields,
  }),
  z.object({
    version: z.literal(CONSENSUS_GROWTH_TRAJECTORY_VERSION),
    ...trajectoryFields,
    consensus: consensusRevenueSchema,
    /** Años 1 y 2; `null` sin un consenso que sirva. */
    nearTermGrowth: z
      .tuple([engineDecimalSchema, engineDecimalSchema])
      .nullable(),
  }),
]);

/** Los años que salen del consenso, o `null`. */
export function nearTermGrowthOf(
  trajectory: DerivedGrowthTrajectory | undefined,
): readonly [string, string] | null {
  return trajectory?.version === CONSENSUS_GROWTH_TRAJECTORY_VERSION
    ? trajectory.nearTermGrowth
    : null;
}

export type DerivedGrowthTrajectory = z.infer<
  typeof derivedGrowthTrajectorySchema
>;

export type GrowthTrajectoryResult =
  | { readonly status: "ready"; readonly trajectory: DerivedGrowthTrajectory }
  | {
      readonly status: "unavailable";
      readonly reason:
        | "revenue_history_insufficient"
        | "revenue_history_non_positive"
        | "revenue_history_discontinuous"
        | "terminal_growth_invalid"
        | "growth_below_terminal";
    };

/** Most recent fiscal year first. A missing year or invalid amount refuses. */
export function deriveGrowthTrajectory(
  history: readonly { fiscalYearEnd: string; value: string }[],
  terminalGrowth: string,
  /** Presente: `2.0.0`, lo use o no. Ausente: `1.0.0`, byte a byte. */
  consensus?: ConsensusRevenue,
): GrowthTrajectoryResult {
  if (history.length < 4)
    return { status: "unavailable", reason: "revenue_history_insufficient" };

  const selected = history.slice(0, 4);
  if (!growthRevenueHistorySchema.safeParse(selected).success)
    return { status: "unavailable", reason: "revenue_history_non_positive" };

  const values = selected.map((year) => parseDecimal(year.value, "revenue"));
  if (values.some((value) => !value.gt(ZERO)))
    return { status: "unavailable", reason: "revenue_history_non_positive" };

  for (let index = 0; index < 3; index += 1) {
    const days = calendarDaysBetween(
      selected[index + 1]!.fiscalYearEnd,
      selected[index]!.fiscalYearEnd,
    );
    if (days < 357 || days > 373)
      return { status: "unavailable", reason: "revenue_history_discontinuous" };
  }

  if (!engineDecimalSchema.safeParse(terminalGrowth).success)
    return { status: "unavailable", reason: "terminal_growth_invalid" };
  const terminal = parseDecimal(terminalGrowth, "terminalGrowth");
  if (terminal.lt(ZERO) || terminal.gt(ONE))
    return { status: "unavailable", reason: "terminal_growth_invalid" };

  const cagr = values[0]!
    .dividedBy(values[3]!)
    .pow(ONE.dividedBy(3))
    .minus(ONE);
  const ceiling = parseDecimal("0.30", "growthCeiling");
  const base = selected[0]!;
  const nearTerm =
    consensus?.status === "used"
      ? consensusRevenueGrowth({
          consensus,
          level: "revenueAverage",
          anchor: base,
          baseRevenue: base.value,
          periodEnds: [
            subtractCalendarYears(base.fiscalYearEnd, -1),
            subtractCalendarYears(base.fiscalYearEnd, -2),
          ],
        })
      : null;
  const start = nearTerm === null ? cagr : nearTerm[1];
  const initial = start.lt(ceiling) ? start : ceiling;
  if (nearTerm === null && initial.lt(terminal))
    return { status: "unavailable", reason: "growth_below_terminal" };

  return {
    status: "ready",
    trajectory: derivedGrowthTrajectorySchema.parse({
      ...(consensus === undefined
        ? { version: DERIVED_GROWTH_TRAJECTORY_VERSION }
        : {
            version: CONSENSUS_GROWTH_TRAJECTORY_VERSION,
            consensus,
            nearTermGrowth:
              nearTerm === null
                ? null
                : nearTerm.map((growth, index) =>
                    formatDecimal(growth, `nearTermGrowth.${index}`),
                  ),
          }),
      revenueHistory: selected,
      terminalGrowth,
      threeYearCagr: formatDecimal(cagr, "threeYearCagr"),
      initialRevenueGrowth: formatDecimal(initial, "initialRevenueGrowth"),
      explicitYears: GROWTH_EXPLICIT_YEARS,
      highGrowthYears: GROWTH_HIGH_YEARS,
      marginConvergenceYears: GROWTH_MARGIN_CONVERGENCE_YEARS,
    }),
  };
}
