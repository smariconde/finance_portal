import type {
  AccountFit,
  StoredIolConnection,
  WealthConnectionEvent,
  WealthHolder,
  WealthHolderStore,
} from "@/modules/wealth/application/wealth-holder-store";
import { WEALTH_HOLDER_LIMIT } from "@/modules/wealth/domain/wealth-holder";

type Row = Omit<WealthHolder, "connection"> & {
  readonly accountKey: string | null;
};

/** Doble en memoria de los titulares; sólo para tests. */
export function createInMemoryWealthHolderStore(): WealthHolderStore & {
  readonly deletions: { deletionId: string; deletedAt: string }[];
} {
  const holders = new Map<string, Row>();
  const connections = new Map<
    string,
    StoredIolConnection & { claimedUntil: string | null }
  >();
  const events = new Map<string, WealthConnectionEvent[]>();
  const deletions: { deletionId: string; deletedAt: string }[] = [];

  const nameTaken = (name: string, except?: string) =>
    [...holders.values()].some(
      (row) =>
        row.holderId !== except &&
        row.name.toLowerCase() === name.toLowerCase(),
    );
  const stored = (holderId: string): StoredIolConnection | null => {
    const row = connections.get(holderId);
    if (row === undefined) return null;
    const { claimedUntil, ...connection } = row;
    void claimedUntil;
    return connection;
  };
  const fit = (holderId: string, accountKey: string): AccountFit => {
    const holder = holders.get(holderId);
    if (holder === undefined) return "not_found";
    if (holder.accountKey !== null && holder.accountKey !== accountKey) {
      return "mismatch";
    }
    return [...holders.values()].some(
      (row) => row.holderId !== holderId && row.accountKey === accountKey,
    )
      ? "taken"
      : "ok";
  };

  return {
    deletions,
    async listHolders() {
      return [...holders.values()].map(({ accountKey, ...row }) => {
        void accountKey;
        const connection = stored(row.holderId);
        return {
          ...row,
          connection:
            connection === null
              ? null
              : {
                  authorizedAt: connection.authorizedAt,
                  refreshExpiresAt: connection.refreshExpiresAt,
                  rejectedAt: connection.rejectedAt,
                },
        };
      });
    },
    async createHolder({ holderId, name, currency, now }) {
      if (nameTaken(name)) return "duplicate_name";
      if (holders.size >= WEALTH_HOLDER_LIMIT) return "limit";
      holders.set(holderId, {
        holderId,
        name,
        currency,
        assistantAllowed: false,
        createdAt: now,
        accountKey: null,
      });
      return "saved";
    },
    async updateHolder({ holderId, name, currency }) {
      const row = holders.get(holderId);
      if (row === undefined) return "not_found";
      if (nameTaken(name, holderId)) return "duplicate_name";
      holders.set(holderId, { ...row, name, currency });
      return "saved";
    },
    async revokeAssistant(holderId) {
      const row = holders.get(holderId);
      if (row === undefined || !row.assistantAllowed) return false;
      holders.set(holderId, { ...row, assistantAllowed: false });
      return true;
    },
    async deleteHolder(holderId, { deletionId, now }) {
      if (!holders.delete(holderId)) return false;
      connections.delete(holderId);
      events.delete(holderId);
      deletions.push({ deletionId, deletedAt: now });
      return true;
    },
    async checkAccount(holderId, accountKey) {
      return fit(holderId, accountKey);
    },
    async saveLogin(login) {
      const result = fit(login.holderId, login.accountKey);
      if (result !== "ok") return result;
      holders.set(login.holderId, {
        ...holders.get(login.holderId)!,
        accountKey: login.accountKey,
        assistantAllowed: login.assistantAllowed,
      });
      connections.set(login.holderId, {
        ...login.tokens,
        authorizedAt: login.authorizedAt,
        rejectedAt: null,
        claimedUntil: null,
      });
      return "ok";
    },
    async readConnection(holderId) {
      return stored(holderId);
    },
    async deleteConnection(holderId) {
      return connections.delete(holderId);
    },
    async claimRefresh(holderId, now, until) {
      const row = connections.get(holderId);
      if (
        row === undefined ||
        row.rejectedAt !== null ||
        (row.claimedUntil !== null &&
          Date.parse(row.claimedUntil) > Date.parse(now))
      ) {
        return null;
      }
      connections.set(holderId, { ...row, claimedUntil: until });
      return stored(holderId);
    },
    async completeRefresh(holderId, fromVersion, tokens) {
      const row = connections.get(holderId);
      if (row === undefined || row.tokenVersion !== fromVersion) return false;
      connections.set(holderId, {
        ...row,
        ...tokens,
        rejectedAt: null,
        claimedUntil: null,
      });
      return true;
    },
    async releaseRefresh(holderId, claimedUntil) {
      const row = connections.get(holderId);
      if (row?.claimedUntil === claimedUntil) {
        connections.set(holderId, { ...row, claimedUntil: null });
      }
    },
    async rejectRefresh(holderId, fromVersion, now) {
      const row = connections.get(holderId);
      if (row === undefined || row.tokenVersion !== fromVersion) return false;
      connections.set(holderId, {
        ...row,
        rejectedAt: now,
        claimedUntil: null,
      });
      return true;
    },
    async recordEvent(holderId, event) {
      if (!holders.has(holderId)) return;
      events.set(holderId, [...(events.get(holderId) ?? []), event]);
    },
    async listEvents(holderId, limit) {
      return [...(events.get(holderId) ?? [])].reverse().slice(0, limit);
    },
  };
}
