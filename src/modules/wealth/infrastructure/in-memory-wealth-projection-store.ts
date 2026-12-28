import type {
  ProjectionRevision,
  WealthProjectionStore,
} from "@/modules/wealth/application/wealth-projection-store";
import { sameProjection } from "@/modules/wealth/domain/wealth-projection";

/** Doble de pruebas: ningún runtime lo construye. */
export function createInMemoryWealthProjectionStore(): WealthProjectionStore {
  let current: ProjectionRevision | null = null;
  return {
    async readCurrent() {
      return current;
    },
    async save({ baseRevision, ...input }) {
      if ((current?.revision ?? null) !== baseRevision) {
        return { state: "conflict" };
      }
      if (current !== null && sameProjection(current.plan, input.plan)) {
        return { state: "unchanged", revision: current.revision };
      }
      current = { ...input, revision: (current?.revision ?? 0) + 1 };
      return { state: "saved", revision: current.revision };
    },
  };
}
