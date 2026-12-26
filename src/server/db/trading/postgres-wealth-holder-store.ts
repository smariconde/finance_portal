import "server-only";

import { and, asc, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  AccountFit,
  IolConnectionSummary,
  StoredIolConnection,
  StoredIolTokens,
  WealthConnectionEvent,
  WealthConnectionEventKind,
  WealthHolder,
  WealthHolderStore,
} from "@/modules/wealth/application/wealth-holder-store";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import {
  operatingCurrencySchema,
  WEALTH_HOLDER_LIMIT,
} from "@/modules/wealth/domain/wealth-holder";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Executor = Pick<Database, "select">;

const holders = schema.wealthHolders;
const connections = schema.wealthIolConnections;
const authorizations = schema.wealthIolAuthorizations;

/** Cada puerta identifica la cuenta a su manera y en su columna. */
const KEY_COLUMN = { mcp: holders.clientKey, api: holders.accountKey } as const;
const keyValue = (door: IolDoor, key: Buffer) =>
  door === "mcp" ? { clientKey: key } : { accountKey: key };
const connectionOf = (holderId: string, door: IolDoor) =>
  and(eq(connections.holderId, holderId), eq(connections.door, door));

/** SQLSTATE `unique_violation`, con el índice que la produjo. */
function violatedIndex(error: unknown): string | null {
  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof error !== "object" || error === null) return null;
    if ("code" in error && error.code === "23505") {
      return "constraint_name" in error ? String(error.constraint_name) : "";
    }
    if (!("cause" in error)) return null;
    error = error.cause;
  }
  return null;
}

function toStored(row: typeof connections.$inferSelect): StoredIolConnection {
  return {
    accessEnvelope: Buffer.from(row.accessEnvelope),
    accessExpiresAt: row.accessExpiresAt.toISOString(),
    refreshEnvelope: Buffer.from(row.refreshEnvelope),
    refreshExpiresAt: row.refreshExpiresAt?.toISOString() ?? null,
    envelopeVersion: row.envelopeVersion,
    tokenVersion: row.tokenVersion,
    updatedAt: row.updatedAt.toISOString(),
    authorizedAt: row.authorizedAt.toISOString(),
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    clientId: row.clientId,
  };
}

/** Una escritura de tokens suelta el reclamo y limpia el rechazo anterior. */
function tokenValues(tokens: StoredIolTokens) {
  return {
    accessEnvelope: tokens.accessEnvelope,
    accessExpiresAt: new Date(tokens.accessExpiresAt),
    refreshEnvelope: tokens.refreshEnvelope,
    refreshExpiresAt:
      tokens.refreshExpiresAt === null
        ? null
        : new Date(tokens.refreshExpiresAt),
    envelopeVersion: tokens.envelopeVersion,
    tokenVersion: tokens.tokenVersion,
    updatedAt: new Date(tokens.updatedAt),
    refreshClaimedUntil: null,
    rejectedAt: null,
  };
}

async function accountFit(
  executor: Executor,
  holderId: string,
  door: IolDoor,
  accountKey: Buffer,
): Promise<AccountFit> {
  const column = KEY_COLUMN[door];
  const rows = await executor
    .select({ holderId: holders.holderId, accountKey: column })
    .from(holders)
    .where(or(eq(holders.holderId, holderId), eq(column, accountKey)));
  const own = rows.find((row) => row.holderId === holderId);
  if (own === undefined) return "not_found";
  if (own.accountKey !== null && !accountKey.equals(own.accountKey)) {
    return "mismatch";
  }
  return rows.some((row) => row.holderId !== holderId) ? "taken" : "ok";
}

/**
 * Titulares del patrimonio en la base de las cuentas (ADR 0093). Cada sentencia
 * lleva el `holder_id`; reclamar, renovar y rechazar son una sola sentencia
 * condicionada, sin transacción abierta mientras se llama a IOL.
 */
export function createPostgresWealthHolderStore(
  database: Database,
): WealthHolderStore {
  return {
    async listHolders() {
      const [rows, links] = await Promise.all([
        database
          .select({
            holderId: holders.holderId,
            name: holders.name,
            currency: holders.operatingCurrency,
            assistantAllowed: holders.assistantAllowed,
            createdAt: holders.createdAt,
            accountBound: sql<boolean>`${holders.clientKey} is not null`,
          })
          .from(holders)
          .orderBy(asc(holders.createdAt), asc(holders.holderId)),
        database
          .select({
            holderId: connections.holderId,
            door: connections.door,
            authorizedAt: connections.authorizedAt,
            refreshExpiresAt: connections.refreshExpiresAt,
            rejectedAt: connections.rejectedAt,
          })
          .from(connections),
      ]);
      const summary = (
        holderId: string,
        door: IolDoor,
      ): IolConnectionSummary | null => {
        const link = links.find(
          (row) => row.holderId === holderId && row.door === door,
        );
        return link === undefined
          ? null
          : {
              authorizedAt: link.authorizedAt.toISOString(),
              refreshExpiresAt: link.refreshExpiresAt?.toISOString() ?? null,
              rejectedAt: link.rejectedAt?.toISOString() ?? null,
            };
      };
      return rows.map((row): WealthHolder => ({
        holderId: row.holderId,
        name: row.name,
        currency: operatingCurrencySchema.parse(row.currency),
        assistantAllowed: row.assistantAllowed,
        createdAt: row.createdAt.toISOString(),
        accountBound: row.accountBound,
        connections: {
          mcp: summary(row.holderId, "mcp"),
          api: summary(row.holderId, "api"),
        },
      }));
    },
    async createHolder({ holderId, name, currency, now }) {
      const at = new Date(now);
      try {
        return await database.transaction(async (transaction) => {
          // El tope se cuenta bajo lock: dos altas juntas no lo pasan.
          await transaction.execute(
            sql`select pg_advisory_xact_lock(hashtext('wealth_holders'))`,
          );
          const rows = await transaction
            .select({ name: holders.name })
            .from(holders);
          if (
            rows.some((row) => row.name.toLowerCase() === name.toLowerCase())
          ) {
            return "duplicate_name" as const;
          }
          if (rows.length >= WEALTH_HOLDER_LIMIT) return "limit" as const;
          await transaction.insert(holders).values({
            holderId,
            name,
            operatingCurrency: currency,
            assistantAllowed: false,
            accountKey: null,
            clientKey: null,
            createdAt: at,
            updatedAt: at,
          });
          return "saved" as const;
        });
      } catch (error) {
        if (violatedIndex(error) === "wealth_holders_name_uidx") {
          return "duplicate_name";
        }
        throw error;
      }
    },
    async updateHolder({ holderId, name, currency, now }) {
      try {
        const rows = await database
          .update(holders)
          .set({ name, operatingCurrency: currency, updatedAt: new Date(now) })
          .where(eq(holders.holderId, holderId))
          .returning({ holderId: holders.holderId });
        return rows.length === 1 ? "saved" : "not_found";
      } catch (error) {
        if (violatedIndex(error) === "wealth_holders_name_uidx") {
          return "duplicate_name";
        }
        throw error;
      }
    },
    async revokeAssistant(holderId, now) {
      const rows = await database
        .update(holders)
        .set({ assistantAllowed: false, updatedAt: new Date(now) })
        .where(
          and(
            eq(holders.holderId, holderId),
            eq(holders.assistantAllowed, true),
          ),
        )
        .returning({ holderId: holders.holderId });
      return rows.length === 1;
    },
    async deleteHolder(holderId, { deletionId, now }) {
      return database.transaction(async (transaction) => {
        // La conexión y el registro caen por la clave foránea.
        const rows = await transaction
          .delete(holders)
          .where(eq(holders.holderId, holderId))
          .returning({ holderId: holders.holderId });
        if (rows.length === 0) return false;
        await transaction
          .insert(schema.wealthHolderDeletions)
          .values({ deletionId, deletedAt: new Date(now) });
        return true;
      });
    },
    async issueAuthorization({
      stateHash,
      holderId,
      clientId,
      verifierEnvelope,
      assistantAllowed,
      createdAt,
      expiresAt,
    }) {
      return database.transaction(async (transaction) => {
        await transaction
          .delete(authorizations)
          .where(lte(authorizations.expiresAt, new Date(createdAt)));
        const [holder] = await transaction
          .select({ holderId: holders.holderId })
          .from(holders)
          .where(eq(holders.holderId, holderId))
          .for("key share");
        if (holder === undefined) return false;
        await transaction.insert(authorizations).values({
          stateHash,
          holderId,
          clientId,
          verifierEnvelope,
          assistantAllowed,
          createdAt: new Date(createdAt),
          expiresAt: new Date(expiresAt),
        });
        return true;
      });
    },
    async consumeAuthorization(stateHash, now) {
      const [row] = await database
        .delete(authorizations)
        .where(
          and(
            eq(authorizations.stateHash, stateHash),
            gt(authorizations.expiresAt, new Date(now)),
          ),
        )
        .returning();
      return row === undefined
        ? null
        : {
            holderId: row.holderId,
            clientId: row.clientId,
            verifierEnvelope: Buffer.from(row.verifierEnvelope),
            assistantAllowed: row.assistantAllowed,
          };
    },
    async checkAccount(holderId, door, accountKey) {
      return accountFit(
        database,
        holderId,
        door,
        Buffer.from(accountKey, "hex"),
      );
    },
    async saveLogin({
      holderId,
      door,
      clientId,
      accountKey,
      assistantAllowed,
      authorizedAt,
      tokens,
    }) {
      const key = Buffer.from(accountKey, "hex");
      const column = KEY_COLUMN[door];
      const values = {
        ...tokenValues(tokens),
        clientId,
        authorizedAt: new Date(authorizedAt),
      };
      try {
        return await database.transaction(async (transaction) => {
          const rows = await transaction
            .update(holders)
            .set({
              ...keyValue(door, key),
              ...(assistantAllowed === null ? {} : { assistantAllowed }),
              updatedAt: new Date(authorizedAt),
            })
            .where(
              and(
                eq(holders.holderId, holderId),
                or(isNull(column), eq(column, key)),
              ),
            )
            .returning({ holderId: holders.holderId });
          if (rows.length === 0) {
            const fit = await accountFit(transaction, holderId, door, key);
            return fit === "ok" ? "mismatch" : fit;
          }
          await transaction
            .insert(connections)
            .values({ holderId, door, ...values })
            .onConflictDoUpdate({
              target: [connections.holderId, connections.door],
              set: values,
            });
          return "ok" as const;
        });
      } catch (error) {
        const index = violatedIndex(error);
        if (
          index === "wealth_holders_account_uidx" ||
          index === "wealth_holders_client_uidx"
        ) {
          return "taken";
        }
        throw error;
      }
    },
    async readConnection(holderId, door) {
      const [row] = await database
        .select()
        .from(connections)
        .where(connectionOf(holderId, door))
        .limit(1);
      return row ? toStored(row) : null;
    },
    async deleteConnections(holderId) {
      const rows = await database
        .delete(connections)
        .where(eq(connections.holderId, holderId))
        .returning({ holderId: connections.holderId });
      return rows.length > 0;
    },
    async claimRefresh(holderId, door, now, until) {
      const [row] = await database
        .update(connections)
        .set({ refreshClaimedUntil: new Date(until) })
        .where(
          and(
            connectionOf(holderId, door),
            isNull(connections.rejectedAt),
            or(
              isNull(connections.refreshClaimedUntil),
              lte(connections.refreshClaimedUntil, new Date(now)),
            ),
          ),
        )
        .returning();
      return row ? toStored(row) : null;
    },
    async completeRefresh(holderId, door, fromVersion, tokens) {
      const rows = await database
        .update(connections)
        .set(tokenValues(tokens))
        .where(
          and(
            connectionOf(holderId, door),
            eq(connections.tokenVersion, fromVersion),
          ),
        )
        .returning({ holderId: connections.holderId });
      return rows.length === 1;
    },
    async releaseRefresh(holderId, door, claimedUntil) {
      await database
        .update(connections)
        .set({ refreshClaimedUntil: null })
        .where(
          and(
            connectionOf(holderId, door),
            eq(connections.refreshClaimedUntil, new Date(claimedUntil)),
          ),
        );
    },
    async rejectRefresh(holderId, door, fromVersion, now) {
      const rows = await database
        .update(connections)
        .set({ rejectedAt: new Date(now), refreshClaimedUntil: null })
        .where(
          and(
            connectionOf(holderId, door),
            eq(connections.tokenVersion, fromVersion),
          ),
        )
        .returning({ holderId: connections.holderId });
      return rows.length === 1;
    },
    async recordEvent(holderId, event) {
      // `for key share`: si el titular se está borrando, no queda un evento suyo.
      await database.execute(sql`
        insert into wealth_connection_events
          (event_id, holder_id, kind, code, occurred_at)
        select ${event.eventId}::uuid, holder_id, ${event.kind}, ${event.code},
          ${event.occurredAt}::timestamptz
        from wealth_holders
        where holder_id = ${holderId}::uuid
        for key share`);
    },
    async listEvents(holderId, limit) {
      const rows = await database
        .select()
        .from(schema.wealthConnectionEvents)
        .where(eq(schema.wealthConnectionEvents.holderId, holderId))
        .orderBy(desc(schema.wealthConnectionEvents.occurredAt))
        .limit(Math.min(Math.max(limit, 1), 100));
      return rows.map((row): WealthConnectionEvent => ({
        eventId: row.eventId,
        kind: row.kind as WealthConnectionEventKind,
        code: row.code,
        occurredAt: row.occurredAt.toISOString(),
      }));
    },
  };
}
