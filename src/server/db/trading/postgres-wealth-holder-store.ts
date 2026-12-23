import "server-only";

import { and, asc, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type {
  AccountFit,
  StoredIolConnection,
  StoredIolTokens,
  WealthConnectionEvent,
  WealthConnectionEventKind,
  WealthHolder,
  WealthHolderStore,
} from "@/modules/wealth/application/wealth-holder-store";
import {
  operatingCurrencySchema,
  WEALTH_HOLDER_LIMIT,
} from "@/modules/wealth/domain/wealth-holder";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
type Executor = Pick<Database, "select">;

const holders = schema.wealthHolders;
const connections = schema.wealthIolConnections;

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
    refreshExpiresAt: row.refreshExpiresAt.toISOString(),
    envelopeVersion: row.envelopeVersion,
    tokenVersion: row.tokenVersion,
    updatedAt: row.updatedAt.toISOString(),
    authorizedAt: row.authorizedAt.toISOString(),
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
  };
}

/** Una escritura de tokens suelta el reclamo y limpia el rechazo anterior. */
function tokenValues(tokens: StoredIolTokens) {
  return {
    accessEnvelope: tokens.accessEnvelope,
    accessExpiresAt: new Date(tokens.accessExpiresAt),
    refreshEnvelope: tokens.refreshEnvelope,
    refreshExpiresAt: new Date(tokens.refreshExpiresAt),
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
  accountKey: Buffer,
): Promise<AccountFit> {
  const rows = await executor
    .select({ holderId: holders.holderId, accountKey: holders.accountKey })
    .from(holders)
    .where(
      or(eq(holders.holderId, holderId), eq(holders.accountKey, accountKey)),
    );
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
      const rows = await database
        .select({
          holderId: holders.holderId,
          name: holders.name,
          currency: holders.operatingCurrency,
          assistantAllowed: holders.assistantAllowed,
          createdAt: holders.createdAt,
          authorizedAt: connections.authorizedAt,
          refreshExpiresAt: connections.refreshExpiresAt,
          rejectedAt: connections.rejectedAt,
        })
        .from(holders)
        .leftJoin(connections, eq(connections.holderId, holders.holderId))
        .orderBy(asc(holders.createdAt), asc(holders.holderId));
      return rows.map((row): WealthHolder => ({
        holderId: row.holderId,
        name: row.name,
        currency: operatingCurrencySchema.parse(row.currency),
        assistantAllowed: row.assistantAllowed,
        createdAt: row.createdAt.toISOString(),
        connection:
          row.authorizedAt === null || row.refreshExpiresAt === null
            ? null
            : {
                authorizedAt: row.authorizedAt.toISOString(),
                refreshExpiresAt: row.refreshExpiresAt.toISOString(),
                rejectedAt: row.rejectedAt?.toISOString() ?? null,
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
    async checkAccount(holderId, accountKey) {
      return accountFit(database, holderId, Buffer.from(accountKey, "hex"));
    },
    async saveLogin({
      holderId,
      accountKey,
      assistantAllowed,
      authorizedAt,
      tokens,
    }) {
      const key = Buffer.from(accountKey, "hex");
      const values = {
        ...tokenValues(tokens),
        authorizedAt: new Date(authorizedAt),
      };
      try {
        return await database.transaction(async (transaction) => {
          const rows = await transaction
            .update(holders)
            .set({
              accountKey: key,
              assistantAllowed,
              updatedAt: new Date(authorizedAt),
            })
            .where(
              and(
                eq(holders.holderId, holderId),
                or(isNull(holders.accountKey), eq(holders.accountKey, key)),
              ),
            )
            .returning({ holderId: holders.holderId });
          if (rows.length === 0) {
            const fit = await accountFit(transaction, holderId, key);
            return fit === "ok" ? "mismatch" : fit;
          }
          await transaction
            .insert(connections)
            .values({ holderId, ...values })
            .onConflictDoUpdate({ target: connections.holderId, set: values });
          return "ok" as const;
        });
      } catch (error) {
        if (violatedIndex(error) === "wealth_holders_account_uidx") {
          return "taken";
        }
        throw error;
      }
    },
    async readConnection(holderId) {
      const [row] = await database
        .select()
        .from(connections)
        .where(eq(connections.holderId, holderId))
        .limit(1);
      return row ? toStored(row) : null;
    },
    async deleteConnection(holderId) {
      const rows = await database
        .delete(connections)
        .where(eq(connections.holderId, holderId))
        .returning({ holderId: connections.holderId });
      return rows.length === 1;
    },
    async claimRefresh(holderId, now, until) {
      const [row] = await database
        .update(connections)
        .set({ refreshClaimedUntil: new Date(until) })
        .where(
          and(
            eq(connections.holderId, holderId),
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
    async completeRefresh(holderId, fromVersion, tokens) {
      const rows = await database
        .update(connections)
        .set(tokenValues(tokens))
        .where(
          and(
            eq(connections.holderId, holderId),
            eq(connections.tokenVersion, fromVersion),
          ),
        )
        .returning({ holderId: connections.holderId });
      return rows.length === 1;
    },
    async releaseRefresh(holderId, claimedUntil) {
      await database
        .update(connections)
        .set({ refreshClaimedUntil: null })
        .where(
          and(
            eq(connections.holderId, holderId),
            eq(connections.refreshClaimedUntil, new Date(claimedUntil)),
          ),
        );
    },
    async rejectRefresh(holderId, fromVersion, now) {
      const rows = await database
        .update(connections)
        .set({ rejectedAt: new Date(now), refreshClaimedUntil: null })
        .where(
          and(
            eq(connections.holderId, holderId),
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
