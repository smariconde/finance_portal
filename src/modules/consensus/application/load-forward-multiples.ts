import {
  createDecimalOperations,
  ONE,
  ZERO,
} from "@/modules/numeric/domain/decimal-policy";
import type { PriceRepository } from "@/modules/prices/application/price-repository";
import { fxRateFor } from "@/modules/prices/domain/declared-fx-rates";
import { sessionSettledAt } from "@/modules/prices/domain/price-freshness";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import {
  consensusAt,
  type ConsensusRevision,
  type ConsensusValues,
} from "../domain/consensus-revisions";
import {
  CONSENSUS_STALE_AFTER_DAYS,
  fiscalYearsAhead,
  forwardPe,
  type ForwardPeReading,
  type ForwardPeReason,
} from "../domain/forward-pe";
import type {
  ConsensusRepository,
  OwnerThreshold,
} from "./consensus-repository";

/** The currency every close of the graph is listed in. */
const LISTING_CURRENCY = "USD";

/** How far back today's reading looks for the last stored close. */
const LAST_CLOSE_LOOKBACK_DAYS = 120;

/** Five years of sessions at most; the history starts at the first capture. */
const HISTORY_CLOSES_LIMIT = 1_300;

/** Currency pairs also trade on days New York does not. */
const FX_CLOSES_LIMIT = 2_000;

export type ConsensusYearDetail = {
  readonly periodEnd: string;
  readonly values: ConsensusValues;
  /** Average now over the average 90 days ago, minus one; `null` without a positive base. */
  readonly change90Days: string | null;
};

export type ForwardPePoint = {
  readonly marketDate: string;
  readonly forwardPe: string | null;
  readonly reason: ForwardPeReason | null;
};

export type ForwardMultiplesView = {
  /** Today's reading: the last stored close against today's consensus. */
  readonly current: ForwardPeReading;
  /** FY1 and FY2 as the source published them, with their spread. */
  readonly years: readonly ConsensusYearDetail[];
  readonly lastCaptureAt: string | null;
  readonly firstCaptureAt: string | null;
  /** One point per stored close since the first capture. */
  readonly history: readonly ForwardPePoint[];
  /** The owner's threshold in force, or `null`. */
  readonly threshold: OwnerThreshold | null;
};

function lastAtOrBefore(
  instants: readonly string[],
  knownAt: string,
): string | null {
  const limit = Date.parse(knownAt);
  let found: string | null = null;
  for (const instant of instants) {
    if (Date.parse(instant) <= limit) found = instant;
  }
  return found;
}

const decimal = createDecimalOperations((code) => new Error(code));

function change90Days(values: ConsensusValues): string | null {
  if (values.epsAverage90DaysAgo === null) return null;
  const before = decimal.parseDecimal(values.epsAverage90DaysAgo, "eps_90d");
  if (!before.greaterThan(ZERO)) return null;
  const now = decimal.parseDecimal(values.epsAverage, "eps_average");
  return decimal.formatDecimal(
    decimal.divide(now, before, "change_90d").minus(ONE),
    "change_90d",
  );
}

function yearsAt(
  revisions: readonly ConsensusRevision[],
  knownAt: string,
): readonly ConsensusYearDetail[] {
  return consensusAt(revisions, knownAt).map((year) => ({
    ...year,
    change90Days: change90Days(year.values),
  }));
}

type ListedClose = {
  readonly marketDate: string;
  readonly close: string;
  readonly currency: string;
};

/**
 * `F6-58`: the source publishes the consensus in the currency of the filer's
 * statements (measured on NVO in DKK and SPOT in EUR), while the close is in
 * dollars. Each close moves to that currency at its own day's stored rate; a
 * day without one keeps its dollars and is refused by name. A receipt that is
 * not one-to-one is never read: nothing says whether its EPS is per receipt or
 * per share.
 */
async function closesInConsensusCurrency(
  closes: readonly ListedClose[],
  consensus: { readonly currency: string; readonly oneToOne: boolean },
  prices: Pick<PriceRepository, "loadBenchmarkSeries">,
): Promise<readonly ListedClose[]> {
  const first = closes[0];
  const last = closes.at(-1);
  const rate = fxRateFor(consensus.currency, LISTING_CURRENCY);
  if (
    consensus.currency === LISTING_CURRENCY ||
    first === undefined ||
    last === undefined ||
    rate === null ||
    !consensus.oneToOne
  ) {
    return closes;
  }
  const rates = new Map(
    (
      await prices.loadBenchmarkSeries({
        benchmarkId: rate.benchmarkId,
        from: first.marketDate,
        to: last.marketDate,
        limit: FX_CLOSES_LIMIT,
      })
    ).map((row) => [row.marketDate, row.close]),
  );
  return closes.map((close) => {
    const fx = rates.get(close.marketDate);
    if (fx === undefined || close.currency !== LISTING_CURRENCY) return close;
    return {
      marketDate: close.marketDate,
      close: decimal.formatDecimal(
        decimal.divide(
          decimal.parseDecimal(close.close, "close"),
          decimal.parseDecimal(fx, "fx"),
          "close_converted",
        ),
        "close_converted",
      ),
      currency: consensus.currency,
    };
  });
}

/**
 * The forward P/E block of a valuation (ADR 0083), read at request time and
 * never written into the run's snapshot: like the price comparison, it is a
 * market reading. Each historical close sees the consensus as known when its
 * session settled, so a later capture never reaches an earlier point.
 */
export async function loadForwardMultiples(
  input: {
    readonly securityId: string;
    readonly legalEntityId: string;
    readonly now: string;
    /** The run's own currency and share basis; dollars when absent. */
    readonly consensus?: {
      readonly currency: string;
      readonly oneToOne: boolean;
    };
  },
  dependencies: {
    readonly consensus: Pick<
      ConsensusRepository,
      "loadRevisions" | "captures" | "loadThresholds"
    >;
    readonly prices: Pick<
      PriceRepository,
      "loadSeries" | "loadBenchmarkSeries"
    >;
  },
): Promise<ForwardMultiplesView> {
  const [revisions, captures, thresholds] = await Promise.all([
    dependencies.consensus.loadRevisions(input.securityId),
    dependencies.consensus.captures(input.securityId),
    dependencies.consensus.loadThresholds(input.legalEntityId, "forward_pe"),
  ]);
  const sorted = [...captures].sort((a, b) => Date.parse(a) - Date.parse(b));
  const firstCaptureAt = sorted[0] ?? null;
  const lastCaptureAt = lastAtOrBefore(sorted, input.now);
  const threshold =
    thresholds
      .filter((row) => Date.parse(row.declaredAt) <= Date.parse(input.now))
      .at(-1) ?? null;

  // The history starts at the first capture; today's reading also needs the
  // last close when it is older than that, to say how far apart they are.
  const firstDay =
    firstCaptureAt === null
      ? null
      : subtractDays(firstCaptureAt.slice(0, 10), CONSENSUS_STALE_AFTER_DAYS);
  const lookBack = subtractDays(
    input.now.slice(0, 10),
    LAST_CLOSE_LOOKBACK_DAYS,
  );
  const listed =
    firstDay === null
      ? []
      : await dependencies.prices.loadSeries({
          securityId: input.securityId,
          from: firstDay < lookBack ? firstDay : lookBack,
          to: null,
          limit: HISTORY_CLOSES_LIMIT,
        });
  const closes =
    input.consensus === undefined
      ? listed
      : await closesInConsensusCurrency(
          listed,
          input.consensus,
          dependencies.prices,
        );
  const consensusCurrency = input.consensus?.currency ?? LISTING_CURRENCY;
  const lastClose = closes.at(-1) ?? null;

  const yearsNow = yearsAt(revisions, input.now);
  const current = forwardPe({
    years: yearsNow.map((year) => ({
      periodEnd: year.periodEnd,
      epsAverage: year.values.epsAverage,
    })),
    capturedOn: lastCaptureAt?.slice(0, 10) ?? null,
    close:
      lastClose === null
        ? null
        : {
            marketDate: lastClose.marketDate,
            close: lastClose.close,
            currency: lastClose.currency,
          },
    consensusCurrency,
  });

  const history: ForwardPePoint[] = [];
  for (const close of closes) {
    const knownAt = sessionSettledAt(close.marketDate);
    const capture = lastAtOrBefore(sorted, knownAt);
    if (capture === null) continue;
    const reading = forwardPe({
      years: yearsAt(revisions, knownAt).map((year) => ({
        periodEnd: year.periodEnd,
        epsAverage: year.values.epsAverage,
      })),
      capturedOn: capture.slice(0, 10),
      close: {
        marketDate: close.marketDate,
        close: close.close,
        currency: close.currency,
      },
      consensusCurrency,
    });
    history.push({
      marketDate: close.marketDate,
      forwardPe: reading.forwardPe,
      reason: reading.forwardPeReason,
    });
  }

  return {
    current,
    // The consensus is shown by today's date, even when the P/E cannot be read.
    years: (() => {
      const ahead = fiscalYearsAhead(
        yearsNow.map((year) => ({
          periodEnd: year.periodEnd,
          epsAverage: year.values.epsAverage,
        })),
        input.now.slice(0, 10),
      );
      return ahead === null
        ? []
        : [ahead.fy1, ahead.fy2].map((year) =>
            yearsNow.find((row) => row.periodEnd === year.periodEnd)!,
          );
    })(),
    lastCaptureAt,
    firstCaptureAt,
    history,
    threshold: threshold?.value === null ? null : threshold,
  };
}
