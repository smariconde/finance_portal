import "server-only";

import {
  checkUnits,
  collectedSavings,
  savingsOperations,
  type SavingsCollected,
  type SavingsCoverage,
  type SavingsOperation,
  type UnitsCheck,
} from "@/modules/savings/domain/savings-operations";
import {
  SAVINGS_BROKER,
  savingsPositions,
} from "@/modules/savings/domain/savings-portfolio";
import type { SavingsPortfolioReading } from "@/modules/savings/domain/savings-reading";
import { savingsSeries } from "@/modules/savings/domain/savings-returns";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  buildFixedIncomeFlows,
  type FixedIncomeFlows,
} from "@/modules/wealth/domain/fixed-income-flows";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
} from "@/modules/wealth/domain/wealth-instrument";
import type { ReturnsSeriesResult } from "@/modules/wealth/domain/wealth-returns";
import { getSavingsStore } from "@/server/persistence/trading/get-savings-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { readBondIndexes } from "@/server/wealth/bond-indexes";
import { readSp500 } from "@/server/wealth/returns";

import { sheetsOf } from "./savings-view";

export type SavingsPayments = Pick<
  FixedIncomeFlows,
  "payments" | "withoutPayments"
>;
export type SavingsHistoryView = {
  /** Los días de la cuenta: la página mide el período elegido. */
  readonly series: ReturnsSeriesResult;
  readonly operations: readonly SavingsOperation[];
  readonly collected: SavingsCollected;
  /** De cuándo a cuándo se leyeron los movimientos. */
  readonly coverage: SavingsCoverage | null;
  /** Ya se leyó desde que se abrió la cuenta. */
  readonly complete: boolean;
  readonly units: UnitsCheck;
  /** Lo que falta cobrar de los bonos y ON que hay hoy; `null` si no hay. */
  readonly payments: SavingsPayments | null;
};

const issuesOf = (reading: SavingsPortfolioReading): string[] => [
  ...new Set(
    savingsPositions(reading)
      .filter((position) => isFixedIncome(assetClassOf(position)))
      .map(issueSymbolOf),
  ),
];

/** Con las mismas fichas y el mismo cálculo que la renta fija de Patrimonio. */
async function upcomingPayments(
  reading: SavingsPortfolioReading | null,
  now: string,
  today: string,
): Promise<SavingsPayments | null> {
  const issues = reading === null ? [] : issuesOf(reading);
  if (reading === null || issues.length === 0) return null;
  const [sheets, book] = await Promise.all([
    sheetsOf(issues),
    readBondIndexes(now),
  ]);
  return buildFixedIncomeFlows({
    accounts: [
      {
        holderId: "balanz",
        name: SAVINGS_BROKER,
        positions: savingsPositions(reading),
        // Sólo lo que viene: lo cobrado sale de los movimientos de Balanz.
        history: { days: [], spans: [] },
        movements: [],
        checkedThrough: null,
        cash: { ars: "0", usd: "0" },
      },
    ],
    sheets,
    book,
    rate: { value: reading.mep, on: reading.on },
    on: today,
  });
}

/** Lo que se puso, lo que rindió y cada movimiento (`F17-03`). No abre la red. */
export async function loadSavingsHistory(
  now: string,
): Promise<SavingsHistoryView> {
  const store = getSavingsStore();
  const today = buenosAiresDay(now);
  const [{ days, movements, coverage }, reading] = await Promise.all([
    store.readHistory(),
    store.latest(),
  ]);
  const openedOn = days[0]?.on ?? null;
  const [sp500, payments] = await Promise.all([
    openedOn === null ? [] : readSp500(subtractDays(openedOn, 10), today),
    upcomingPayments(reading, now, today),
  ]);
  const operations = savingsOperations(movements);
  return {
    series: savingsSeries({ days, sp500 }),
    operations,
    collected: collectedSavings(operations, today),
    coverage,
    complete:
      openedOn !== null && coverage !== null && coverage.from <= openedOn,
    units: checkUnits({ operations, coverage, openedOn, reading }),
    payments,
  };
}

/**
 * Los bonos y ON de los ahorros, para que Patrimonio pida también sus fichas. Si la
 * base no responde, esa lectura sigue sin ellos.
 */
export async function savingsIssues(): Promise<readonly string[]> {
  try {
    const reading = await getSavingsStore().latest();
    return reading === null ? [] : issuesOf(reading);
  } catch (error) {
    console.error("savings issues failed", safeErrorSummary(error));
    return [];
  }
}
