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
  wealthSeries,
  possibleTransfers,
  type Level,
  type ReturnCurrency,
  type ReturnsSeriesResult,
  type WealthReturnsResult,
} from "@/modules/wealth/domain/wealth-returns";
import { getMacroSeriesRepository } from "@/server/persistence/get-macro-series-repository";
import { getPriceRepository } from "@/server/persistence/get-price-repository";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

import { scopedHolders, type HolderScope } from "./holder-scope";

/** Inflación mensual del BCRA, la misma que encadena `/argentina`. */
const MONTHLY_INFLATION = 27;

export type ReturnsView = {
  readonly holders: readonly {
    readonly holderId: string;
    readonly name: string;
  }[];
  readonly selected: string | null;
  readonly currency: ReturnCurrency;
  readonly result: ReturnsSeriesResult;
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

/** El S&P 500 con dividendos guardado; vacío si la base de análisis no responde. */
export const readSp500 = (from: string, to: string) =>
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

/** Lo guardado que hace falta para medir; una vez para todas las cuentas. */
async function readReturnInputs(
  currency: ReturnCurrency,
  now: string,
  scope: HolderScope,
) {
  const store = getWealthAccountStore();
  const on = buenosAiresDay(now);
  const holders = await scopedHolders(scope);
  const accounts = await Promise.all(
    holders.map(async ({ holderId, name }) => {
      const [days, movements] = await Promise.all([
        store.listDays(holderId),
        store.listMovements(holderId, firstIncomeDay(on)),
      ]);
      return { holderId, name, days, movements };
    }),
  );
  const first = accounts.flatMap(({ days }) => days[0]?.date ?? []).sort()[0];
  const [sp500, inflation] =
    first === undefined
      ? [[], []]
      : await Promise.all([
          readSp500(subtractDays(first, 10), on),
          currency === "ARS" ? readInflation(now) : [],
        ]);
  return { on, accounts, sp500, inflation };
}

/** Cuánto se puso y cuánto rindió (`F16-09`), de lo guardado. No habla con IOL. */
export async function loadReturnsView(
  requested: string | null,
  currency: ReturnCurrency,
  now: string,
): Promise<ReturnsView> {
  const { on, accounts, sp500, inflation } = await readReturnInputs(
    currency,
    now,
    null,
  );
  const selected =
    accounts.find(({ holderId }) => holderId === requested)?.holderId ?? null;
  const shown = accounts.filter(
    ({ holderId }) => selected === null || holderId === selected,
  );
  const nameOf = new Map(
    accounts.map(({ holderId, name }) => [holderId, name]),
  );
  return {
    holders: accounts.map(({ holderId, name }) => ({ holderId, name })),
    selected,
    currency,
    result: wealthSeries({ holders: shown, currency, sp500, inflation }),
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
        ? possibleTransfers(accounts).map((row) => ({
            ...row,
            from: nameOf.get(row.from)!,
            to: nameOf.get(row.to)!,
          }))
        : [],
  };
}

export type ScopedReturns = {
  /** `null` es la suma de las cuentas del alcance. */
  readonly holder: string | null;
  readonly result: WealthReturnsResult;
};

/** El rendimiento de cada cuenta del alcance y, si son varias, el de todas juntas. */
export async function loadScopedReturns(
  currency: ReturnCurrency,
  now: string,
  scope: HolderScope,
): Promise<readonly ScopedReturns[]> {
  const { accounts, sp500, inflation } = await readReturnInputs(
    currency,
    now,
    scope,
  );
  const measure = (
    holder: string | null,
    holders: typeof accounts,
  ): ScopedReturns => ({
    holder,
    result: buildWealthReturns({ holders, currency, sp500, inflation }),
  });
  return [
    ...accounts.map((account) => measure(account.name, [account])),
    ...(accounts.length > 1 ? [measure(null, accounts)] : []),
  ];
}
