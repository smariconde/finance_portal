import "server-only";

import { readMacroSeries } from "@/modules/macro-series/application/read-macro-series";
import { bcraSeriesKey } from "@/modules/macro-series/domain/bcra-monetary-source";
import { SP500_TOTAL_RETURN_BENCHMARK_ID } from "@/modules/prices/domain/declared-benchmarks";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import { pointInTimeQuerySchema } from "@/modules/temporal/domain/point-in-time-query";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  collectedByMonth,
  firstIncomeDay,
  type WealthIncome,
} from "@/modules/wealth/domain/wealth-income";
import {
  buildWealthReturns,
  possibleTransfers,
  type HolderDays,
  type Level,
  type ReturnCurrency,
  type WealthReturnsResult,
} from "@/modules/wealth/domain/wealth-returns";
import { getMacroSeriesRepository } from "@/server/persistence/get-macro-series-repository";
import { getPriceRepository } from "@/server/persistence/get-price-repository";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

/** Inflación mensual del BCRA, la misma que encadena `/argentina`. */
const MONTHLY_INFLATION = 27;

export type ReturnsView = {
  readonly holders: readonly {
    readonly holderId: string;
    readonly name: string;
  }[];
  readonly selected: string | null;
  readonly currency: ReturnCurrency;
  readonly result: WealthReturnsResult;
  readonly income: WealthIncome;
  /** Salidas y entradas iguales entre las dos cuentas, en días distintos. */
  readonly transfers: readonly {
    readonly from: string;
    readonly to: string;
    readonly leftOn: string;
    readonly arrivedOn: string;
  }[];
};

/** La base de análisis es otra: si no responde, la referencia queda sin nivel. */
async function orEmpty(
  name: string,
  read: () => Promise<readonly Level[]>,
): Promise<readonly Level[]> {
  try {
    return await read();
  } catch (error) {
    console.error(`wealth ${name} read failed`, safeErrorSummary(error));
    return [];
  }
}

const readSp500 = (from: string, to: string) =>
  orEmpty("benchmark", async () =>
    (
      await getPriceRepository().loadBenchmarkSeries({
        benchmarkId: SP500_TOTAL_RETURN_BENCHMARK_ID,
        from,
        to,
        limit: 10_000,
      })
    ).map(({ marketDate, close }) => ({ on: marketDate, value: close })),
  );

const readInflation = (now: string) =>
  orEmpty("inflation", async () => {
    const reading = await readMacroSeries(
      bcraSeriesKey(MONTHLY_INFLATION),
      pointInTimeQuerySchema.parse({
        effectiveAt: now,
        knownAt: now,
        revisionPolicy: "as_known",
        knowledgeBasis: "public_availability",
        sourcePolicyVersion: "source-policy-1.0.0",
      }),
      getMacroSeriesRepository(),
    );
    return reading.status !== "read"
      ? []
      : reading.points.flatMap(({ periodOn, value }) =>
          value === null ? [] : [{ on: periodOn, value }],
        );
  });

/** Cuánto se puso y cuánto rindió (`F16-09`), de lo guardado. No habla con IOL. */
export async function loadReturnsView(
  requested: string | null,
  currency: ReturnCurrency,
  now: string,
): Promise<ReturnsView> {
  const store = getWealthAccountStore();
  const on = buenosAiresDay(now);
  const holders = await getWealthHolderStore().listHolders();
  const selected =
    holders.find(({ holderId }) => holderId === requested)?.holderId ?? null;
  const accounts = await Promise.all(
    holders.map(async ({ holderId, name }) => {
      const [days, movements] = await Promise.all([
        store.listDays(holderId),
        store.listMovements(holderId, firstIncomeDay(on)),
      ]);
      return { holderId, name, days, movements };
    }),
  );
  const shown = accounts.filter(
    ({ holderId }) => selected === null || holderId === selected,
  );
  const first = shown.flatMap(({ days }) => days[0]?.date ?? []).sort()[0];
  const [sp500, inflation] =
    first === undefined
      ? [[], []]
      : await Promise.all([
          readSp500(subtractDays(first, 10), on),
          currency === "ARS" ? readInflation(now) : [],
        ]);
  const nameOf = new Map(holders.map(({ holderId, name }) => [holderId, name]));
  const days: readonly HolderDays[] = accounts;
  return {
    holders: holders.map(({ holderId, name }) => ({ holderId, name })),
    selected,
    currency,
    result: buildWealthReturns({ holders: shown, currency, sp500, inflation }),
    income: collectedByMonth({
      movements: shown.flatMap(({ movements }) =>
        movements.flatMap((row) =>
          row.state === "recorded" ? [row.movement] : [],
        ),
      ),
      mep: new Map(
        shown.flatMap((account) =>
          account.days.map(({ date, mep }): [string, string] => [date, mep]),
        ),
      ),
      currency,
      on,
    }),
    transfers:
      selected === null
        ? possibleTransfers(days).map((row) => ({
            ...row,
            from: nameOf.get(row.from)!,
            to: nameOf.get(row.to)!,
          }))
        : [],
  };
}
