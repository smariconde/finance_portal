import type { WealthReaders } from "@/modules/owner-mcp/application/wealth-datasets";
import {
  calendarDaysBetween,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";
import {
  readPlanStatus,
  routeContribution,
} from "@/modules/wealth/domain/contribution-router";
import {
  buildFixedIncomeCatalog,
  type StoredQuote,
} from "@/modules/wealth/domain/fixed-income-catalog";
import { buildFixedIncomeFlows } from "@/modules/wealth/domain/fixed-income-flows";
import { holdingHistoryOf } from "@/modules/wealth/domain/holding-history";
import { idleCash } from "@/modules/wealth/domain/idle-cash";
import type {
  IolAccountDay,
  IolPosition,
} from "@/modules/wealth/domain/iol-account";
import type { IolInstrumentSheet } from "@/modules/wealth/domain/iol-instrument-sheet";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import type { WealthPolicy } from "@/modules/wealth/domain/wealth-policy";
import { buildWealthPortfolio } from "@/modules/wealth/domain/wealth-portfolio";
import { buildWealthReturns } from "@/modules/wealth/domain/wealth-returns";
import {
  syntheticBalances,
  syntheticPosition,
  syntheticSnapshot,
} from "@/modules/wealth/infrastructure/synthetic-iol-account";

/**
 * Dos cuentas inventadas para los evals y los tests del MCP (`F16-10`), pasadas por
 * los mismos cálculos que las páginas. Nada sale de una cuenta real: ni los
 * instrumentos, ni los montos, ni el plan.
 */
const MEP = "1000";

const sheet = (
  symbol: string,
  issuer: string,
  maturityDate: string,
  payments: IolInstrumentSheet["payments"],
): IolInstrumentSheet => ({
  symbol,
  subtype: "note",
  issuer,
  sector: "Energía",
  law: "ny",
  paymentCurrency: "USD",
  settlementCurrency: "USD",
  bondType: "hard_dolar",
  issueDate: "2025-11-20",
  maturityDate,
  rating: null,
  couponType: "fixed",
  couponFrequency: "semi_annual",
  couponRate: "0.08",
  billRate: null,
  dayCount: "30/360",
  payments,
});
const pays = (number: number, on: string, amortization = "0") => ({
  number,
  on,
  amortization,
  coupon: "8",
});
const SHEETS = new Map([
  [
    "SYN1O",
    sheet("SYN1O", "Emisor Sintético Uno", "2028-05-20", [
      pays(1, "2026-05-20"),
      pays(2, "2026-11-20"),
      pays(3, "2027-05-20"),
      pays(4, "2027-11-22"),
      pays(5, "2028-05-20", "100"),
    ]),
  ],
  [
    "SYN2O",
    sheet("SYN2O", "Emisor Sintético Dos", "2029-12-15", [
      pays(1, "2026-06-15"),
      pays(2, "2026-12-15"),
      pays(3, "2027-06-15"),
      pays(4, "2027-12-15"),
      pays(5, "2028-06-15"),
      pays(6, "2028-12-15"),
      pays(7, "2029-06-15"),
      pays(8, "2029-12-15", "100"),
    ]),
  ],
]);

const note = (symbol: string, quantity: string) =>
  syntheticPosition({
    symbol,
    type: "obligaciones_negociables",
    assetClass: "",
    lotSize: "100",
    quantity,
    price: "100000",
    totalCost: String(Number(quantity) * 950),
    unrealizedPl: String(Number(quantity) * 50),
  });
const fund = (quantity: string) =>
  syntheticPosition({
    symbol: "SYNX",
    type: "cedear",
    quantity,
    price: "10000",
    totalCost: String(Number(quantity) * 8000),
    unrealizedPl: String(Number(quantity) * 2000),
  });

type Account = {
  readonly holderId: string;
  readonly name: string;
  readonly currency: "ARS" | "USD";
  readonly positions: readonly IolPosition[];
  readonly ars: string;
  readonly usd: string;
  /** Un año parejo, en dólares: con cuánto empezó, qué se depositó y qué ganó. */
  readonly year: {
    readonly start: number;
    readonly deposit: number;
    readonly gain: number;
  };
};
const ACCOUNTS: readonly Account[] = [
  {
    holderId: "a",
    name: "Titular A",
    currency: "ARS",
    positions: [fund("300"), note("SYN1O", "2000")],
    ars: "1000000",
    usd: "0",
    year: { start: 4400, deposit: 1000, gain: 600 },
  },
  {
    holderId: "b",
    name: "Titular B",
    currency: "USD",
    positions: [note("SYN2O", "3000")],
    ars: "0",
    usd: "1000",
    year: { start: 3900, deposit: 0, gain: 100 },
  },
];

const FIRST_DAY = "2025-11-30";
const DEPOSIT_DAY = "2026-06-01";
const LAST_DAY = "2026-11-30";

function yearOf({ year }: Account): readonly IolAccountDay[] {
  const total = calendarDaysBetween(FIRST_DAY, LAST_DAY);
  return Array.from({ length: total + 1 }, (_, index) => {
    const date = subtractDays(FIRST_DAY, -index);
    const value = (
      year.start +
      (date >= DEPOSIT_DAY ? year.deposit : 0) +
      (year.gain * index) / total
    ).toFixed(2);
    return {
      date,
      equityArs: String(Number(value) * Number(MEP)),
      equityMep: value,
      equityCcl: value,
      mep: MEP,
      ccl: MEP,
      depositsArs: "0",
      depositsUsd: date === DEPOSIT_DAY ? String(year.deposit) : "0",
      withdrawalsArs: "0",
      withdrawalsUsd: "0",
      pledged: false,
    };
  });
}

const POLICY: WealthPolicy = {
  classes: [
    {
      key: "global_equity",
      targetPercent: "50",
      bandPoints: "5",
      instrument: "SYNX",
    },
    {
      key: "corporate_bond",
      targetPercent: "40",
      bandPoints: "5",
      instrument: null,
    },
    {
      key: "liquidity",
      targetPercent: "10",
      bandPoints: null,
      instrument: null,
    },
  ],
  reserveUsd: null,
  minimumUsd: null,
  issuerCapPercent: "25",
  sectorCapPercent: null,
  argentinaCapPercent: null,
  ladderYears: [2, 4],
};

const quote = (symbol: string, price: string, session: string) =>
  ({
    symbol,
    name: symbol,
    currency: "USD",
    panel: "notes",
    session,
    capturedAt: `${session}T18:00:00.000Z`,
    last: price,
    volume: "100000",
    bid: { price: String(Number(price) - 0.5), size: "1000" },
    ask: { price, size: "1000" },
  }) as StoredQuote;

/** Las lecturas del asistente con los permisos que diga el test. */
export function syntheticWealth(
  now: string,
  allowed: readonly string[] = ["a", "b"],
): WealthReaders {
  const on = buenosAiresDay(now);
  const shown = ACCOUNTS.filter(({ holderId }) => allowed.includes(holderId));
  const snapshots = shown.map((account) =>
    syntheticSnapshot({
      on,
      capturedAt: now,
      balances: syntheticBalances(account.ars, account.usd),
      positions: account.positions,
      reportedPositionsArs: String(
        account.positions.reduce(
          (total, row) =>
            total +
            (Number(row.quantity) * Number(row.price)) / Number(row.lotSize),
          0,
        ),
      ),
    }),
  );
  const rate = { value: MEP, on };
  const portfolio = buildWealthPortfolio({
    accounts: shown.map(({ holderId, name }, index) => ({
      holderId,
      name,
      snapshot: snapshots[index]!,
    })),
    sheets: SHEETS,
    rate,
    companySectors: new Map(),
  });
  const quotes = [
    quote("SYN1D", "101", "2026-11-30"),
    quote("SYN2D", "98", "2026-11-30"),
  ];
  const catalog = buildFixedIncomeCatalog({
    board: {
      quotes,
      activity: quotes.map(({ symbol, panel, session }) => ({
        symbol,
        panel,
        amount: 1_000_000,
        lastTradedOn: session,
      })),
    },
    sheets: SHEETS,
    held: new Set(
      shown.flatMap(({ positions }) => positions.map(({ symbol }) => symbol)),
    ),
    book: null,
  });
  const measure = (holders: readonly Account[]) =>
    buildWealthReturns({
      holders: holders.map((account) => ({
        holderId: account.holderId,
        days: yearOf(account),
      })),
      currency: "USD",
      sp500: [],
      inflation: [],
    });
  return {
    holders: async () =>
      ACCOUNTS.map(({ holderId, name }) => ({
        label: name,
        allowed: allowed.includes(holderId),
        connection: "connected",
      })),
    portfolio: async () => portfolio,
    flows: async () =>
      buildFixedIncomeFlows({
        accounts: shown.map((account) => ({
          holderId: account.holderId,
          name: account.name,
          positions: account.positions,
          history: holdingHistoryOf([
            { on: "2026-11-02", positions: account.positions },
            { on, positions: account.positions },
          ]),
          movements: [],
          checkedThrough: on,
          cash: { ars: account.ars, usd: account.usd },
        })),
        sheets: SHEETS,
        book: null,
        rate,
        on,
      }),
    returns: async () => [
      ...shown.map((account) => ({
        holder: account.name,
        result: measure([account]),
      })),
      ...(shown.length > 1 ? [{ holder: null, result: measure(shown) }] : []),
    ],
    bonds: async () => catalog,
    idleCash: async () =>
      idleCash({
        accounts: shown.map(({ holderId, name }, index) => ({
          holderId,
          name,
          balances: snapshots[index]!.balances,
          readAt: now,
        })),
        funds: [],
        rates: [],
        now,
      }),
    plan: async () => ({
      revision: 1,
      recordedAt: "2026-11-02T12:00:00.000Z",
      policy: POLICY,
      status: readPlanStatus({ portfolio, policy: POLICY, on }),
    }),
    route: async (contribution) =>
      routeContribution({
        portfolio,
        policy: POLICY,
        holders: shown.map(({ holderId, name, currency }) => ({
          holderId,
          name,
          currency,
        })),
        notes:
          catalog?.families.find(({ family }) => family === "notes_usd")
            ?.rows ?? null,
        contribution,
        on,
      }),
  };
}
