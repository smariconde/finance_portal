import type {
  StoredSheet,
  WealthAccountStore,
  WealthSyncRun,
} from "@/modules/wealth/application/wealth-account-store";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import {
  movementKey,
  type StoredMovement,
} from "@/modules/wealth/domain/iol-movements";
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
    async listSheets(symbols) {
      return symbols.flatMap((symbol) => sheets.get(symbol) ?? []);
    },
  };
}
