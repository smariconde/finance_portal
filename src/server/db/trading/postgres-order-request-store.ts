import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import {
  linkMayBeOpen,
  type OrderRequestStatus,
  type OrderRequestStore,
  type StoredOrderRequest,
} from "@/modules/wealth/application/order-request-store";
import { sameOrder } from "@/modules/wealth/application/order-service";
import { orderRequestSchema } from "@/modules/wealth/domain/iol-orders";

import * as schema from "./schema";

const requests = schema.wealthOrderRequests;
const holders = schema.wealthHolders;
/** Más que lo que dura cualquier enlace de IOL. */
const RECENT_REQUEST_MS = 60 * 60_000;

function toRequest(row: typeof requests.$inferSelect): StoredOrderRequest {
  const order = orderRequestSchema.parse(row.payload);
  return {
    requestId: row.requestId,
    holderId: row.holderId,
    kind: order.kind,
    order,
    status: row.status as OrderRequestStatus,
    code: row.code,
    requestedAt: row.requestedAt.toISOString(),
    answeredAt: row.answeredAt?.toISOString() ?? null,
    linkExpiresAt: row.linkExpiresAt?.toISOString() ?? null,
  };
}

export function createPostgresOrderRequestStore(
  database: PostgresJsDatabase<typeof schema>,
): OrderRequestStore {
  return {
    open: ({ requestId, holderId, order, now }) =>
      database.transaction(async (transaction) => {
        // El titular queda tomado: dos pedidos iguales a la vez no abren dos enlaces.
        const [holder] = await transaction
          .select({ allowed: holders.assistantAllowed })
          .from(holders)
          .where(eq(holders.holderId, holderId))
          .for("update");
        if (holder?.allowed !== true) return { state: "not_allowed" };
        const [known] = await transaction
          .select()
          .from(requests)
          .where(eq(requests.requestId, requestId));
        if (known !== undefined)
          return { state: "known", request: toRequest(known) };
        const recent = await transaction
          .select()
          .from(requests)
          .where(
            and(
              eq(requests.holderId, holderId),
              gt(
                requests.requestedAt,
                new Date(Date.parse(now) - RECENT_REQUEST_MS),
              ),
            ),
          );
        const open = recent
          .map(toRequest)
          .find(
            (row) => sameOrder(row.order, order) && linkMayBeOpen(row, now),
          );
        if (open !== undefined) return { state: "link_open", request: open };
        await transaction.insert(requests).values({
          requestId,
          holderId,
          kind: order.kind,
          payload: order,
          status: "asked",
          requestedAt: new Date(now),
        });
        return { state: "opened" };
      }),
    async answer(requestId, answer, now) {
      const [row] = await database
        .select({ requestedAt: requests.requestedAt })
        .from(requests)
        .where(eq(requests.requestId, requestId));
      if (row === undefined) return;
      const at = new Date(now);
      await database
        .update(requests)
        .set({
          status: answer.status,
          code: answer.code,
          answeredAt: at < row.requestedAt ? row.requestedAt : at,
          linkExpiresAt:
            answer.linkExpiresAt === null
              ? null
              : new Date(answer.linkExpiresAt),
        })
        .where(
          and(eq(requests.requestId, requestId), eq(requests.status, "asked")),
        );
    },
    async list(holderId, limit) {
      const rows = await database
        .select()
        .from(requests)
        .where(eq(requests.holderId, holderId))
        .orderBy(desc(requests.requestedAt))
        .limit(limit);
      return rows.map(toRequest);
    },
  };
}
