import {
  POLICY_HISTORY,
  type PolicyRevision,
  type WealthPolicyStore,
} from "@/modules/wealth/application/wealth-policy-store";
import { samePolicy } from "@/modules/wealth/domain/wealth-policy";

/** Doble de pruebas: ningún runtime lo construye. */
export function createInMemoryWealthPolicyStore(): WealthPolicyStore {
  const rows: PolicyRevision[] = [];
  const append = (row: Omit<PolicyRevision, "revision">) => {
    rows.unshift({ ...row, revision: rows.length + 1 });
    return { state: "saved" as const, revision: rows.length };
  };
  return {
    async listRevisions() {
      return rows.slice(0, POLICY_HISTORY);
    },
    async save({ baseRevision, ...input }) {
      const current = rows[0];
      if ((current?.revision ?? null) !== baseRevision) {
        return { state: "conflict" };
      }
      return current !== undefined && samePolicy(current.policy, input.policy)
        ? { state: "unchanged", revision: current.revision }
        : append({ ...input, undoes: null });
    },
    async undo({ revision, version, recordedAt }) {
      const [current, previous] = rows;
      if (current?.revision !== revision || previous === undefined) {
        return { state: "conflict" };
      }
      return append({
        version,
        recordedAt,
        policy: previous.policy,
        reason: `Deshacer la revisión ${revision}`,
        undoes: revision,
      });
    },
  };
}
