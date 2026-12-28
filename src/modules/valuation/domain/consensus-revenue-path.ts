import { z } from "zod";

import {
  calendarDaysBetween,
  subtractCalendarYears,
} from "@/modules/temporal/domain/calendar-date";
import {
  calendarDateSchema,
  utcTimestampSchema,
} from "@/modules/temporal/domain/temporal-version";

import {
  engineDecimalSchema,
  ONE,
  parseDecimal,
  ZERO,
  type Dec,
} from "./decimal-policy";

/**
 * El consenso de ventas de los años 1 y 2 (`F6-39`, ADR 0085). Lo comparten
 * `derived-assumptions-3.0.0` y, desde `F6-59`, la trayectoria de crecimiento.
 */
export const CONSENSUS_REVENUE_PATH_VERSION = "consensus-revenue-path-1.0.0";
export const CONSENSUS_REVENUE_SOURCE_ID = "alpha-vantage";
export const CONSENSUS_REVENUE_DATASET = "alpha-vantage.earnings-estimates";
/** La moneda del consenso si nadie declara otra: la de un emisor de EE. UU. */
export const CONSENSUS_REVENUE_CURRENCY = "USD";
/** Captura y `as_of` a no más de esto, como el forward P/E. */
export const CONSENSUS_REVENUE_STALE_AFTER_DAYS = 7;
/** FY1 es el ejercicio siguiente a FY0, y FY2 el siguiente a FY1. */
const CONSENSUS_MIN_YEAR_DAYS = 350;
const CONSENSUS_MAX_YEAR_DAYS = 380;
/** Años explícitos que vienen del consenso. */
export const CONSENSUS_REVENUE_YEARS = 2;

/** Un ejercicio del consenso tal como estaba vigente al corte. */
const consensusRevenueYearSchema = z.object({
  /** El fin de mes con que la fuente etiqueta el ejercicio. */
  periodEnd: calendarDateSchema,
  revenueAverage: engineDecimalSchema,
  revenueLow: engineDecimalSchema,
  revenueHigh: engineDecimalSchema,
  analystCount: z.number().int().min(0).nullable(),
  /** La captura que publicó esta revisión. */
  availableAt: utcTimestampSchema,
});

export type ConsensusRevenueYear = z.infer<typeof consensusRevenueYearSchema>;

export const CONSENSUS_REVENUE_REASONS = [
  "no_consensus",
  "stale_consensus",
  "insufficient_horizons",
  "fiscal_year_gap",
  "revenue_incomplete",
  "non_positive_revenue",
  "currency_mismatch",
] as const;

export type ConsensusRevenueReason = (typeof CONSENSUS_REVENUE_REASONS)[number];

export const consensusRevenueSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("used"),
    rule: z.literal(CONSENSUS_REVENUE_PATH_VERSION),
    sourceId: z.literal(CONSENSUS_REVENUE_SOURCE_ID),
    datasetId: z.literal(CONSENSUS_REVENUE_DATASET),
    /** La última captura visible al corte: la que fecha el consenso. */
    capturedAt: utcTimestampSchema,
    /** Sólo si no son dólares (`F6-59`): la declarada para el emisor. */
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/u)
      .optional(),
    fy1: consensusRevenueYearSchema,
    fy2: consensusRevenueYearSchema,
  }),
  z.object({
    status: z.literal("not_used"),
    rule: z.literal(CONSENSUS_REVENUE_PATH_VERSION),
    reason: z.enum(CONSENSUS_REVENUE_REASONS),
    /** `null` sin ninguna captura visible al corte. */
    capturedAt: utcTimestampSchema.nullable(),
  }),
]);

export type ConsensusRevenue = z.infer<typeof consensusRevenueSchema>;

/**
 * `consensus-revenue-path-1.0.0`, la decisión: FY1 es el primer ejercicio del
 * consenso que cierra después de FY0, a un año de FY0, y FY2 el siguiente.
 * Lo que no alcanza se nombra; nunca se completa con la historia.
 */
export function selectConsensusRevenue(input: {
  /** Los ejercicios vigentes al corte, no retirados, en cualquier orden. */
  readonly years: readonly {
    readonly periodEnd: string;
    readonly revenueAverage: string | null;
    readonly revenueLow: string | null;
    readonly revenueHigh: string | null;
    readonly analystCount: number | null;
    readonly availableAt: string;
  }[];
  /** La última captura visible al corte. */
  readonly capturedAt: string | null;
  /** El cierre del último ejercicio de la historia (FY0). */
  readonly historyEnd: string;
  /** El cierre del año base: FY0 o el del 10-Q en un TTM. */
  readonly baseAsOf: string;
  readonly asOf: string;
  readonly currency: string;
  /**
   * La fuente no dice la moneda: publica en la de los estados del emisor. Un
   * 20-F la declara (`consensusCurrency`); sin declarar, dólares.
   */
  readonly consensusCurrency?: string | undefined;
}): ConsensusRevenue {
  const consensusCurrency =
    input.consensusCurrency ?? CONSENSUS_REVENUE_CURRENCY;
  const notUsed = (reason: ConsensusRevenueReason): ConsensusRevenue => ({
    status: "not_used",
    rule: CONSENSUS_REVENUE_PATH_VERSION,
    reason,
    capturedAt: input.capturedAt,
  });

  if (input.capturedAt === null || input.years.length === 0) {
    return notUsed("no_consensus");
  }

  if (
    Math.abs(calendarDaysBetween(input.capturedAt.slice(0, 10), input.asOf)) >
    CONSENSUS_REVENUE_STALE_AFTER_DAYS
  ) {
    return notUsed("stale_consensus");
  }

  if (input.currency !== consensusCurrency) {
    return notUsed("currency_mismatch");
  }

  const [fy1, fy2] = [...input.years]
    .filter((year) => year.periodEnd > input.historyEnd)
    .sort((left, right) => left.periodEnd.localeCompare(right.periodEnd));

  if (fy1 === undefined || fy2 === undefined) {
    return notUsed("insufficient_horizons");
  }

  const yearApart = (from: string, to: string) => {
    const days = calendarDaysBetween(from, to);
    return days >= CONSENSUS_MIN_YEAR_DAYS && days <= CONSENSUS_MAX_YEAR_DAYS;
  };

  if (
    !yearApart(input.historyEnd, fy1.periodEnd) ||
    !yearApart(fy1.periodEnd, fy2.periodEnd) ||
    input.baseAsOf >= fy1.periodEnd
  ) {
    return notUsed("fiscal_year_gap");
  }

  const complete = (year: typeof fy1) =>
    year.revenueAverage !== null &&
    year.revenueLow !== null &&
    year.revenueHigh !== null
      ? {
          periodEnd: year.periodEnd,
          revenueAverage: year.revenueAverage,
          revenueLow: year.revenueLow,
          revenueHigh: year.revenueHigh,
          analystCount: year.analystCount,
          availableAt: year.availableAt,
        }
      : null;
  const first = complete(fy1);
  const second = complete(fy2);

  if (first === null || second === null) {
    return notUsed("revenue_incomplete");
  }

  if (
    [first, second].some((year) =>
      [year.revenueAverage, year.revenueLow, year.revenueHigh].some(
        (value) => !parseDecimal(value, "consensus.revenue").greaterThan(ZERO),
      ),
    )
  ) {
    return notUsed("non_positive_revenue");
  }

  return {
    status: "used",
    rule: CONSENSUS_REVENUE_PATH_VERSION,
    sourceId: CONSENSUS_REVENUE_SOURCE_ID,
    datasetId: CONSENSUS_REVENUE_DATASET,
    capturedAt: input.capturedAt,
    ...(consensusCurrency === CONSENSUS_REVENUE_CURRENCY
      ? {}
      : { currency: consensusCurrency }),
    fy1: first,
    fy2: second,
  };
}

export type ConsensusLevel = "revenueAverage" | "revenueLow" | "revenueHigh";

/**
 * `consensus-revenue-path-1.0.0`, el camino: niveles de ventas en FY0, FY1 y
 * FY2 fechados en el calendario fiscal de la empresa (FY0 más uno y más dos
 * años, no el fin de mes de la etiqueta), interpolados geométricamente por
 * días y extendidos después de FY2 a la tasa FY1→FY2. Devuelve el crecimiento
 * de los años 1 y 2: el nivel al cierre de cada período sobre el anterior,
 * con las ventas reales del año base como punto de partida.
 */
export function consensusRevenueGrowth(input: {
  readonly consensus: Extract<ConsensusRevenue, { status: "used" }>;
  readonly level: ConsensusLevel;
  /** FY0: el último ejercicio de la historia. */
  readonly anchor: { readonly fiscalYearEnd: string; readonly value: string };
  /** Las ventas del año base: FY0, o el TTM al cierre del 10-Q. */
  readonly baseRevenue: string;
  /** Los cierres de los períodos 1 y 2. */
  readonly periodEnds: readonly [string, string];
}): readonly [Dec, Dec] {
  const t0 = input.anchor.fiscalYearEnd;
  const t1 = subtractCalendarYears(t0, -1);
  const t2 = subtractCalendarYears(t0, -2);
  const l0 = parseDecimal(input.anchor.value, "consensus.anchor");
  const l1 = parseDecimal(input.consensus.fy1[input.level], "consensus.fy1");
  const l2 = parseDecimal(input.consensus.fy2[input.level], "consensus.fy2");
  const segment = (
    from: string,
    start: Dec,
    to: string,
    end: Dec,
    at: string,
  ) =>
    start.times(
      end
        .dividedBy(start)
        .pow(
          parseDecimal(String(calendarDaysBetween(from, at)), "days").dividedBy(
            parseDecimal(String(calendarDaysBetween(from, to)), "span"),
          ),
        ),
    );
  const levelAt = (at: string) =>
    at <= t1 ? segment(t0, l0, t1, l1, at) : segment(t1, l1, t2, l2, at);
  const first = levelAt(input.periodEnds[0]);
  const second = levelAt(input.periodEnds[1]);

  return [
    first.dividedBy(parseDecimal(input.baseRevenue, "baseRevenue")).minus(ONE),
    second.dividedBy(first).minus(ONE),
  ];
}

/**
 * El consenso congelado vuelve a decidirse igual con lo que la corrida sabe:
 * la captura no es posterior al corte ni sus revisiones a la captura, y la
 * misma selección sobre los dos ejercicios elige esos dos ejercicios.
 */
export function consensusDecisionHolds(input: {
  consensus: Extract<ConsensusRevenue, { status: "used" }>;
  historyEnd: string;
  baseAsOf: string;
  run: { asOf: string; knownAt: string; currency: string } | undefined;
}): boolean {
  const { consensus, run } = input;

  if (run === undefined) {
    return false;
  }

  const captured = Date.parse(consensus.capturedAt);

  if (
    captured > Date.parse(run.knownAt) ||
    [consensus.fy1, consensus.fy2].some(
      (year) => Date.parse(year.availableAt) > captured,
    )
  ) {
    return false;
  }

  const again = selectConsensusRevenue({
    years: [consensus.fy1, consensus.fy2],
    capturedAt: consensus.capturedAt,
    historyEnd: input.historyEnd,
    baseAsOf: input.baseAsOf,
    asOf: run.asOf,
    currency: run.currency,
    consensusCurrency: consensus.currency,
  });

  const sameYear = (left: ConsensusRevenueYear, right: ConsensusRevenueYear) =>
    left.periodEnd === right.periodEnd &&
    left.revenueAverage === right.revenueAverage &&
    left.revenueLow === right.revenueLow &&
    left.revenueHigh === right.revenueHigh &&
    left.analystCount === right.analystCount &&
    left.availableAt === right.availableAt;

  return (
    again.status === "used" &&
    sameYear(again.fy1, consensus.fy1) &&
    sameYear(again.fy2, consensus.fy2)
  );
}
