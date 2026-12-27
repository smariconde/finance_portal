import type {
  StoredIssuer,
  StoredSheet,
  WealthAccountStore,
  WealthSyncRun,
} from "@/modules/wealth/application/wealth-account-store";
import { closedAt } from "@/modules/wealth/domain/byma-settlement";
import {
  amountOf,
  type StoredQuote,
} from "@/modules/wealth/domain/fixed-income-catalog";
import type { FundQuote } from "@/modules/wealth/domain/cafci-funds";
import type { RepoRate } from "@/modules/wealth/domain/idle-cash";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import {
  movementKey,
  type StoredMovement,
} from "@/modules/wealth/domain/iol-movements";
import { holdingHistoryOf } from "@/modules/wealth/domain/holding-history";
import type { AccountSnapshot } from "@/modules/wealth/domain/wealth-portfolio";

type Account = {
  readonly snapshots: Map<string, AccountSnapshot>;
  readonly days: Map<string, IolAccountDay>;
  readonly movements: Map<string, StoredMovement>;
  readonly runs: WealthSyncRun[];
  window: { historyFrom: string; checkedThrough: string } | null;
  claimedUntil: string | null;
};

const latest = <T>(map: Map<string, T>): T | null =>
  [...map].sort(([a], [b]) => b.localeCompare(a))[0]?.[1] ?? null;

/** Doble en memoria de las cuentas leídas; sólo para tests. */
export function createInMemoryWealthAccountStore(
  holderIds: readonly string[],
): WealthAccountStore & {
  runs(holderId: string): readonly WealthSyncRun[];
} {
  const accounts = new Map<string, Account>(
    holderIds.map((id) => [
      id,
      {
        snapshots: new Map(),
        days: new Map(),
        movements: new Map(),
        runs: [],
        window: null,
        claimedUntil: null,
      },
    ]),
  );
  const sheets = new Map<string, StoredSheet>();
  const quotes = new Map<string, StoredQuote>();
  const funds = new Map<string, FundQuote>();
  const rates = new Map<string, RepoRate>();
  const issuers = new Map<string, StoredIssuer>();

  return {
    runs: (holderId) => accounts.get(holderId)?.runs ?? [],
    async readState(holderId) {
      const account = accounts.get(holderId);
      if (account === undefined) {
        return { snapshot: null, lastDay: null, attempts: {} };
      }
      return {
        snapshot: latest(account.snapshots),
        lastDay: latest(account.days),
        attempts: Object.fromEntries(
          account.runs.map(({ part, status, finishedAt, code }) => [
            part,
            { status, finishedAt, code },
          ]),
        ),
      };
    },
    async listDays(holderId) {
      return [...(accounts.get(holderId)?.days.values() ?? [])].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
    },
    async claim(holderId, now, until) {
      const account = accounts.get(holderId);
      if (
        account === undefined ||
        (account.claimedUntil !== null &&
          Date.parse(account.claimedUntil) > Date.parse(now))
      ) {
        return false;
      }
      account.claimedUntil = until;
      return true;
    },
    async complete(holderId, claimedUntil, run, write) {
      const account = accounts.get(holderId);
      if (account?.claimedUntil !== claimedUntil) return false;
      switch (write.part) {
        case "account":
          account.snapshots.set(write.snapshot.on, write.snapshot);
          break;
        case "history":
          for (const day of write.days) account.days.set(day.date, day);
          break;
        case "movements":
          for (const row of write.revisions) {
            account.movements.set(movementKey(row.movement), row);
          }
          account.window = {
            historyFrom: write.historyFrom,
            checkedThrough: write.checkedThrough,
          };
          break;
        case "sheets":
          for (const row of write.sheets) sheets.set(row.symbol, row);
          break;
        case "panel":
          for (const row of write.quotes) {
            const key = `${row.session}:${row.symbol}`;
            const kept = quotes.get(key);
            if (
              kept === undefined ||
              Date.parse(kept.capturedAt) < Date.parse(closedAt(row.session))
            ) {
              quotes.set(key, row);
            }
          }
          break;
        case "funds":
          for (const row of write.funds) {
            const key = `${row.code}:${row.on}`;
            const kept = funds.get(key);
            funds.set(
              key,
              row.monthChange === null && kept !== undefined
                ? {
                    ...row,
                    monthChange: kept.monthChange,
                    monthFrom: kept.monthFrom,
                  }
                : row,
            );
          }
          break;
        case "repos":
          for (const row of write.rates) {
            const key = `${row.currency}:${row.dueOn}`;
            if (row.rate !== null || !rates.get(key)?.rate) rates.set(key, row);
          }
          break;
        case "issuers": {
          const kept = issuers.get(write.check.cuit);
          const statements = new Map(
            (kept?.statements ?? []).map((row) => [row.closedOn, row]),
          );
          for (const row of write.statements) {
            const other = statements.get(row.closedOn);
            if (other === undefined || other.number <= row.number) {
              statements.set(row.closedOn, row);
            }
          }
          const ratings = new Map(
            (kept?.ratings ?? []).map((row) => [row.on, row]),
          );
          if (write.rating !== null) ratings.set(write.rating.on, write.rating);
          issuers.set(write.check.cuit, {
            check: { ...write.check, outdated: false },
            statements: [...statements.values()].sort((a, b) =>
              a.closedOn.localeCompare(b.closedOn),
            ),
            ratings: [...ratings.values()].sort((a, b) =>
              a.on.localeCompare(b.on),
            ),
          });
        }
      }
      account.runs.push(run);
      account.claimedUntil = null;
      return true;
    },
    async fail(holderId, claimedUntil, run) {
      const account = accounts.get(holderId);
      if (account === undefined) return;
      account.runs.push(run);
      if (account.claimedUntil === claimedUntil) account.claimedUntil = null;
    },
    async readMovementWindow(holderId) {
      return accounts.get(holderId)?.window ?? null;
    },
    async listMovements(holderId, from) {
      return [...(accounts.get(holderId)?.movements.values() ?? [])]
        .filter(({ movement }) => movement.on >= from)
        .sort(
          (a, b) =>
            a.movement.on.localeCompare(b.movement.on) ||
            movementKey(a.movement).localeCompare(movementKey(b.movement)),
        );
    },
    async readHoldingHistory(holderId, from) {
      return holdingHistoryOf(
        [...(accounts.get(holderId)?.snapshots.values() ?? [])].filter(
          ({ on }) => on >= from,
        ),
      );
    },
    async listSheets(symbols) {
      return symbols.flatMap((symbol) => sheets.get(symbol) ?? []);
    },
    async listFundQuotes(from) {
      return [...funds.values()]
        .filter(({ on }) => on >= from)
        .sort(
          (a, b) => a.code.localeCompare(b.code) || a.on.localeCompare(b.on),
        );
    },
    async listRepoRates(from) {
      return [...rates.values()]
        .filter(({ dueOn }) => dueOn >= from)
        .sort(
          (a, b) =>
            a.currency.localeCompare(b.currency) ||
            a.dueOn.localeCompare(b.dueOn),
        );
    },
    async listIssuers() {
      return [...issuers.values()].sort((a, b) =>
        a.check.cuit.localeCompare(b.check.cuit),
      );
    },
    async readQuoteBoard(from) {
      const rows = [...quotes.values()].sort(
        (a, b) =>
          a.session.localeCompare(b.session) ||
          a.symbol.localeCompare(b.symbol),
      );
      const session = rows.at(-1)?.session;
      const activity = new Map<
        string,
        Awaited<
          ReturnType<WealthAccountStore["readQuoteBoard"]>
        >["activity"][number]
      >();
      for (const row of rows) {
        const amount = amountOf(row);
        if (row.session < from || amount <= 0) continue;
        activity.set(row.symbol, {
          symbol: row.symbol,
          panel: row.panel,
          amount: amount + (activity.get(row.symbol)?.amount ?? 0),
          lastTradedOn: row.session,
        });
      }
      return {
        quotes: rows.filter((row) => row.session === session),
        activity: [...activity.values()].sort((a, b) =>
          a.symbol.localeCompare(b.symbol),
        ),
      };
    },
  };
}
