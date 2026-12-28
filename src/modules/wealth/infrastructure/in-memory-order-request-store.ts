import {
  linkMayBeOpen,
  type OrderRequestStore,
  type StoredOrderRequest,
} from "@/modules/wealth/application/order-request-store";
import { sameOrder } from "@/modules/wealth/application/order-service";

/** Doble de pruebas y del portal inventado de los evals; nunca un modo. */
export function createInMemoryOrderRequestStore(
  allowed: (holderId: string) => boolean = () => true,
): OrderRequestStore {
  const rows = new Map<string, StoredOrderRequest>();
  return {
    async open({ requestId, holderId, order, now }) {
      if (!allowed(holderId)) return { state: "not_allowed" };
      const known = rows.get(requestId);
      if (known !== undefined) return { state: "known", request: known };
      const open = [...rows.values()].find(
        (row) =>
          row.holderId === holderId &&
          sameOrder(row.order, order) &&
          linkMayBeOpen(row, now),
      );
      if (open !== undefined) return { state: "link_open", request: open };
      rows.set(requestId, {
        requestId,
        holderId,
        kind: order.kind,
        order,
        status: "asked",
        code: null,
        requestedAt: now,
        answeredAt: null,
        linkExpiresAt: null,
      });
      return { state: "opened" };
    },
    async answer(requestId, answer, now) {
      const row = rows.get(requestId);
      if (row?.status === "asked")
        rows.set(requestId, { ...row, ...answer, answeredAt: now });
    },
    async list(holderId, limit) {
      return [...rows.values()]
        .filter((row) => row.holderId === holderId)
        .reverse()
        .slice(0, limit);
    },
  };
}
