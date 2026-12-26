import "server-only";

import { desc, isNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import {
  POLICY_HISTORY,
  type PolicyRevision,
  type SavePolicyResult,
  type WealthPolicyStore,
} from "@/modules/wealth/application/wealth-policy-store";
import {
  samePolicy,
  wealthPolicySchema,
} from "@/modules/wealth/domain/wealth-policy";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;
const policies = schema.wealthPolicies;

function toRevision(row: typeof policies.$inferSelect): PolicyRevision {
  return {
    revision: row.revision,
    version: row.version,
    policy: wealthPolicySchema.parse(row.policy),
    reason: row.reason,
    undoes: row.undoes,
    recordedAt: row.recordedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

/** La política en la base de trading: una transacción corta sobre la vigente. */
export function createPostgresWealthPolicyStore(
  database: Database,
): WealthPolicyStore {
  type Next = Omit<PolicyRevision, "revision" | "recordedAt">;
  async function write(
    recordedAt: string,
    decide: (latest: readonly PolicyRevision[]) => Next | SavePolicyResult,
  ): Promise<SavePolicyResult> {
    try {
      return await database.transaction(async (transaction) => {
        // La vigente queda tomada: el que espera ve la que escribió el otro.
        await transaction
          .select({ revision: policies.revision })
          .from(policies)
          .where(isNull(policies.supersededAt))
          .for("update");
        const rows = await transaction
          .select()
          .from(policies)
          .orderBy(desc(policies.revision))
          .limit(2);
        const next = decide(rows.map(toRevision));
        if ("state" in next) return next;
        const current = rows[0];
        const at = new Date(recordedAt);
        const instant =
          current !== undefined && at < current.recordedAt
            ? current.recordedAt
            : at;
        await transaction
          .update(policies)
          .set({ supersededAt: instant })
          .where(isNull(policies.supersededAt));
        const revision = (current?.revision ?? 0) + 1;
        await transaction
          .insert(policies)
          .values({ ...next, revision, recordedAt: instant });
        return { state: "saved", revision };
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { state: "conflict" };
      throw error;
    }
  }

  return {
    async listRevisions() {
      const rows = await database
        .select()
        .from(policies)
        .orderBy(desc(policies.revision))
        .limit(POLICY_HISTORY);
      return rows.map(toRevision);
    },
    save: ({ baseRevision, policy, version, reason, recordedAt }) =>
      write(recordedAt, ([current]) => {
        if ((current?.revision ?? null) !== baseRevision) {
          return { state: "conflict" };
        }
        return current !== undefined && samePolicy(current.policy, policy)
          ? { state: "unchanged", revision: current.revision }
          : { policy, version, reason, undoes: null };
      }),
    undo: ({ revision, version, recordedAt }) =>
      write(recordedAt, ([current, previous]) =>
        current?.revision !== revision || previous === undefined
          ? { state: "conflict" }
          : {
              policy: previous.policy,
              version,
              reason: `Deshacer la revisión ${revision}`,
              undoes: revision,
            },
      ),
  };
}
