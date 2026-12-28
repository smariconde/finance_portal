import "server-only";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  readNoteLadder,
  type NoteGuide,
  type PlanBlock,
} from "@/modules/wealth/domain/contribution-router";
import {
  buildFixedIncomeFlows,
  FLOW_HISTORY_DAYS,
  type FixedIncomeFlows,
} from "@/modules/wealth/domain/fixed-income-flows";
import type { IndexBook } from "@/modules/wealth/domain/index-book";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
  type AssetClass,
} from "@/modules/wealth/domain/wealth-instrument";
import type {
  MepRate,
  WealthPortfolio,
} from "@/modules/wealth/domain/wealth-portfolio";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthPolicyStore } from "@/server/persistence/trading/get-wealth-policy-store";

import { readBondIndexes } from "./bond-indexes";
import { loadDollarNotes } from "./fixed-income";
import { scopedHolders, type HolderScope } from "./holder-scope";
import { loadWealthView } from "./wealth-portfolio";

export type Maturity = {
  readonly symbol: string;
  readonly assetClass: AssetClass;
  readonly issuer: string | null;
  readonly sector: string | null;
  readonly maturityDate: string | null;
  readonly valueUsd: string | null;
  readonly holders: readonly string[];
};
export type FlowsView = {
  readonly hasHolders: boolean;
  readonly capturedAt: string | null;
  /** Titulares sin ninguna lectura: sus pagos no están. */
  readonly missing: readonly string[];
  readonly rate: MepRate | null;
  readonly flows: FixedIncomeFlows;
  readonly maturities: readonly Maturity[];
  /** `null` si el plan no tiene escalones. */
  readonly ladder: NoteGuide | { readonly blocked: PlanBlock } | null;
};

async function readFlows(input: {
  readonly now: string;
  readonly scope: HolderScope;
  readonly cash: ReadonlyMap<string, { ars: string; usd: string }>;
  readonly rate: MepRate | null;
  readonly readIndexes: () => Promise<IndexBook | null>;
}): Promise<FixedIncomeFlows> {
  const store = getWealthAccountStore();
  const on = buenosAiresDay(input.now);
  const since = subtractDays(on, FLOW_HISTORY_DAYS);
  const holders = await scopedHolders(input.scope);
  const accounts = await Promise.all(
    holders.map(async ({ holderId, name }) => {
      const [state, history, movements, window] = await Promise.all([
        store.readState(holderId),
        store.readHoldingHistory(holderId, since),
        store.listMovements(holderId, since),
        store.readMovementWindow(holderId),
      ]);
      return {
        holderId,
        name,
        positions: state.snapshot?.positions ?? [],
        history,
        movements: movements.flatMap((row) =>
          row.state === "recorded" ? [row.movement] : [],
        ),
        checkedThrough: window?.checkedThrough ?? null,
        cash: input.cash.get(holderId) ?? { ars: "0", usd: "0" },
      };
    }),
  );
  const issues = [
    ...new Set(
      accounts
        .flatMap(({ positions, history }) => [...positions, ...history.spans])
        .filter((row) => isFixedIncome(assetClassOf(row)))
        .map(issueSymbolOf),
    ),
  ];
  const [sheets, book] = await Promise.all([
    store.listSheets(issues),
    issues.length === 0 ? null : input.readIndexes(),
  ]);
  return buildFixedIncomeFlows({
    accounts,
    sheets: new Map(sheets.map(({ symbol, sheet }) => [symbol, sheet])),
    book,
    rate: input.rate,
    on,
  });
}

const flowsOf = (
  portfolio: WealthPortfolio,
  now: string,
  scope: HolderScope,
): Promise<FixedIncomeFlows> =>
  readFlows({
    now,
    scope,
    cash: new Map(
      portfolio.accounts.map(({ holderId, cashArs, cashUsd }) => [
        holderId,
        { ars: cashArs ?? "0", usd: cashUsd ?? "0" },
      ]),
    ),
    rate: portfolio.rate,
    readIndexes: () => readBondIndexes(now),
  });

/** Los pagos y cobros de las cuentas de un alcance, sin el plan (`F16-10`). */
export async function loadScopedFlows(
  now: string,
  scope: HolderScope,
): Promise<FixedIncomeFlows> {
  const { portfolio } = await loadWealthView(null, now, {
    withCompanies: false,
    scope,
  });
  return flowsOf(portfolio, now, scope);
}

/** Cobros, vencimientos y escalera (`F16-07`), de lo guardado. No habla con IOL. */
export async function loadFlowsView(now: string): Promise<FlowsView> {
  const [{ portfolio, holders }, [current]] = await Promise.all([
    loadWealthView(null, now, { withCompanies: false }),
    getWealthPolicyStore().listRevisions(),
  ]);
  const policy =
    current === undefined || current.policy.ladderYears.length === 0
      ? null
      : current.policy;
  const [flows, notes] = await Promise.all([
    flowsOf(portfolio, now, null),
    policy === null ? null : loadDollarNotes(now),
  ]);
  return {
    hasHolders: holders.length > 0,
    capturedAt:
      portfolio.accounts
        .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
        .sort()[0] ?? null,
    missing: portfolio.missing,
    rate: portfolio.rate,
    flows,
    maturities: portfolio.holdings
      .filter(({ assetClass }) => isFixedIncome(assetClass))
      .map((row) => ({
        symbol: row.symbol,
        assetClass: row.assetClass,
        issuer: row.issuer,
        sector: row.sector,
        maturityDate: row.maturityDate,
        valueUsd: row.valueUsd,
        holders: row.parts.map(({ name }) => name),
      })),
    ladder:
      policy === null
        ? null
        : readNoteLadder({ portfolio, policy, notes, on: flows.on }),
  };
}

export type PaymentDate = Pick<
  FixedIncomeFlows["payments"][number],
  "symbol" | "issuer" | "paysOn" | "pays" | "state"
>;

/** Los días de pago para `/calendario`: sin importes, así no pide los índices. */
export async function loadPaymentDates(
  now: string,
): Promise<readonly PaymentDate[]> {
  const { payments } = await readFlows({
    now,
    scope: null,
    cash: new Map(),
    rate: null,
    readIndexes: async () => null,
  });
  const dates = new Map<string, PaymentDate>();
  for (const { symbol, issuer, paysOn, pays, state } of payments) {
    const key = `${paysOn}:${symbol}`;
    // Dos titulares con la misma emisión son un día de pago; manda el demorado.
    if (!dates.has(key) || state === "late") {
      dates.set(key, { symbol, issuer, paysOn, pays, state });
    }
  }
  return [...dates.values()];
}
