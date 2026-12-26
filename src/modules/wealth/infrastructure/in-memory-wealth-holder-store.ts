import type {
  AccountFit,
  IolAuthorization,
  IolConnectionSummary,
  StoredIolConnection,
  WealthConnectionEvent,
  WealthHolder,
  WealthHolderStore,
} from "@/modules/wealth/application/wealth-holder-store";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import { WEALTH_HOLDER_LIMIT } from "@/modules/wealth/domain/wealth-holder";

type Row = Omit<WealthHolder, "connections" | "accountBound"> & {
  readonly accountKeys: Readonly<Record<IolDoor, string | null>>;
};
const slot = (holderId: string, door: IolDoor) => `${door}:${holderId}`;

/** Doble en memoria de los titulares; sólo para tests. */
export function createInMemoryWealthHolderStore(): WealthHolderStore & {
  readonly deletions: { deletionId: string; deletedAt: string }[];
} {
  const holders = new Map<string, Row>();
  const connections = new Map<
    string,
    StoredIolConnection & { claimedUntil: string | null }
  >();
  const authorizations = new Map<
    string,
    IolAuthorization & { readonly expiresAt: string }
  >();
  const events = new Map<string, WealthConnectionEvent[]>();
  const deletions: { deletionId: string; deletedAt: string }[] = [];

  const nameTaken = (name: string, except?: string) =>
    [...holders.values()].some(
      (row) =>
        row.holderId !== except &&
        row.name.toLowerCase() === name.toLowerCase(),
    );
  const stored = (
    holderId: string,
    door: IolDoor,
  ): StoredIolConnection | null => {
    const row = connections.get(slot(holderId, door));
    if (row === undefined) return null;
    const { claimedUntil, ...connection } = row;
    void claimedUntil;
    return connection;
  };
  const summary = (
    holderId: string,
    door: IolDoor,
  ): IolConnectionSummary | null => {
    const row = connections.get(slot(holderId, door));
    return row === undefined
      ? null
      : {
          authorizedAt: row.authorizedAt,
          refreshExpiresAt: row.refreshExpiresAt,
          rejectedAt: row.rejectedAt,
        };
  };
  const fit = (
    holderId: string,
    door: IolDoor,
    accountKey: string,
  ): AccountFit => {
    const holder = holders.get(holderId);
    if (holder === undefined) return "not_found";
    const own = holder.accountKeys[door];
    if (own !== null && own !== accountKey) {
      return "mismatch";
    }
    return [...holders.values()].some(
      (row) =>
        row.holderId !== holderId && row.accountKeys[door] === accountKey,
    )
      ? "taken"
      : "ok";
  };

  return {
    deletions,
    async listHolders() {
      return [...holders.values()].map(({ accountKeys, ...row }) => ({
        ...row,
        accountBound: accountKeys.mcp !== null,
        connections: {
          mcp: summary(row.holderId, "mcp"),
          api: summary(row.holderId, "api"),
        },
      }));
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
        accountKeys: { mcp: null, api: null },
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
      connections.delete(slot(holderId, "mcp"));
      connections.delete(slot(holderId, "api"));
      for (const [key, row] of authorizations) {
        if (row.holderId === holderId) authorizations.delete(key);
      }
      events.delete(holderId);
      deletions.push({ deletionId, deletedAt: now });
      return true;
    },
    async issueAuthorization({ stateHash, createdAt, ...authorization }) {
      if (!holders.has(authorization.holderId)) return false;
      for (const [key, row] of authorizations) {
        if (Date.parse(row.expiresAt) <= Date.parse(createdAt)) {
          authorizations.delete(key);
        }
      }
      authorizations.set(stateHash.toString("hex"), authorization);
      return true;
    },
    async consumeAuthorization(stateHash, now) {
      const key = stateHash.toString("hex");
      const row = authorizations.get(key);
      authorizations.delete(key);
      if (row === undefined || Date.parse(row.expiresAt) <= Date.parse(now)) {
        return null;
      }
      const { expiresAt, ...authorization } = row;
      void expiresAt;
      return authorization;
    },
    async checkAccount(holderId, door, accountKey) {
      return fit(holderId, door, accountKey);
    },
    async saveLogin({ holderId, door, accountKey, ...login }) {
      const result = fit(holderId, door, accountKey);
      if (result !== "ok") return result;
      const holder = holders.get(holderId)!;
      holders.set(holderId, {
        ...holder,
        accountKeys: { ...holder.accountKeys, [door]: accountKey },
        assistantAllowed: login.assistantAllowed ?? holder.assistantAllowed,
      });
      connections.set(slot(holderId, door), {
        ...login.tokens,
        clientId: login.clientId,
        authorizedAt: login.authorizedAt,
        rejectedAt: null,
        claimedUntil: null,
      });
      return "ok";
    },
    async readConnection(holderId, door) {
      return stored(holderId, door);
    },
    async deleteConnections(holderId) {
      const mcp = connections.delete(slot(holderId, "mcp"));
      const api = connections.delete(slot(holderId, "api"));
      return mcp || api;
    },
    async claimRefresh(holderId, door, now, until) {
      const row = connections.get(slot(holderId, door));
      if (
        row === undefined ||
        row.rejectedAt !== null ||
        (row.claimedUntil !== null &&
          Date.parse(row.claimedUntil) > Date.parse(now))
      ) {
        return null;
      }
      connections.set(slot(holderId, door), { ...row, claimedUntil: until });
      return stored(holderId, door);
    },
    async completeRefresh(holderId, door, fromVersion, tokens) {
      const row = connections.get(slot(holderId, door));
      if (row === undefined || row.tokenVersion !== fromVersion) return false;
      connections.set(slot(holderId, door), {
        ...row,
        ...tokens,
        rejectedAt: null,
        claimedUntil: null,
      });
      return true;
    },
    async releaseRefresh(holderId, door, claimedUntil) {
      const row = connections.get(slot(holderId, door));
      if (row?.claimedUntil === claimedUntil) {
        connections.set(slot(holderId, door), { ...row, claimedUntil: null });
      }
    },
    async rejectRefresh(holderId, door, fromVersion, now) {
      const row = connections.get(slot(holderId, door));
      if (row === undefined || row.tokenVersion !== fromVersion) return false;
      connections.set(slot(holderId, door), {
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
