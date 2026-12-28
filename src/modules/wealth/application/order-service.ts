import type { AccountParseResult } from "@/modules/account-security/domain/exact-response";
import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  IOL_MCP_URL,
  mcpCallBody,
  parseMcpAccessMode,
  parseMcpActivities,
} from "@/modules/wealth/domain/iol-mcp";
import type { IolMovement } from "@/modules/wealth/domain/iol-movements";
import {
  orderCallBody,
  parseOrderReply,
  type OrderReply,
  type OrderRequest,
} from "@/modules/wealth/domain/iol-orders";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";

import type {
  OrderAnswer,
  OrderRequestStore,
  StoredOrderRequest,
} from "./order-request-store";

/**
 * Pide a IOL que valide una orden (`F16-13`, ADR 0093) y devuelve su respuesta. El
 * pedido se anota antes de llamar; el mismo identificador no vuelve a salir, y la misma
 * orden tampoco mientras su enlace se pueda confirmar. Una respuesta perdida no se
 * reintenta: validar no manda nada y un enlace que nadie vio vence solo.
 */
export type OrderDependencies = {
  readonly egress: EgressFetch;
  readonly store: OrderRequestStore;
  readonly now: () => string;
};

export type OrderResult =
  | OrderReply
  | {
      readonly state: "already_requested" | "link_open";
      readonly previous: StoredOrderRequest;
    }
  /** Sin `previous`: puede ser de un titular que no dio permiso. */
  | { readonly state: "request_id_reused" }
  | { readonly state: "not_allowed" }
  /** El titular dejó la cuenta en sólo lectura, o en «Automático». */
  | { readonly state: "read_only_access" | "access_mode_refused" }
  | { readonly state: "failed"; readonly code: string };

class IolReplyError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "IolReplyError";
  }
}

function codeOf(error: unknown): string {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (/^[a-z0-9_]{1,64}$/u.test(code)) return code;
  }
  return "unexpected";
}

async function call<T>(
  egress: EgressFetch,
  input: {
    readonly sourceId: "iol-mcp" | "iol-mcp-orders";
    readonly holderId: string;
    readonly body: Uint8Array;
    readonly parse: (body: Uint8Array) => AccountParseResult<T>;
  },
): Promise<T> {
  const response = await egress({
    sourceId: input.sourceId,
    url: IOL_MCP_URL,
    method: "POST",
    body: input.body,
    contentType: "application/json",
    accept: "application/json, text/event-stream",
    credentialSubject: input.holderId,
  });
  if (response.status !== 200)
    throw new IolReplyError(`http_${response.status}`);
  const parsed = input.parse(response.body);
  if (!parsed.ok) throw new IolReplyError(parsed.code);
  return parsed.value;
}

const accessMode = (egress: EgressFetch, holderId: string) =>
  call(egress, {
    sourceId: "iol-mcp",
    holderId,
    body: mcpCallBody("get_access_mode"),
    parse: parseMcpAccessMode,
  });

/** `jsonb` no conserva el orden de las claves. */
export function sameOrder(left: OrderRequest, right: OrderRequest): boolean {
  const canonical = (order: OrderRequest) =>
    JSON.stringify(
      Object.entries(order).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  return canonical(left) === canonical(right);
}

export async function requestOrder(
  { egress, store, now }: OrderDependencies,
  input: {
    readonly requestId: string;
    readonly holderId: string;
    readonly order: OrderRequest;
  },
): Promise<OrderResult> {
  const { requestId, holderId, order } = input;
  const opened = await store.open({ requestId, holderId, order, now: now() });
  if (opened.state === "not_allowed") return { state: "not_allowed" };
  if (opened.state === "link_open")
    return { state: "link_open", previous: opened.request };
  if (opened.state === "known") {
    const same =
      opened.request.holderId === holderId &&
      sameOrder(opened.request.order, order);
    return same
      ? { state: "already_requested", previous: opened.request }
      : { state: "request_id_reused" };
  }

  const close = (
    status: OrderAnswer["status"],
    code: string | null = null,
    linkExpiresAt: string | null = null,
  ) => store.answer(requestId, { status, code, linkExpiresAt }, now());

  let reply: OrderReply;
  try {
    const mode = await accessMode(egress, holderId);
    if (mode !== "confirm") {
      const state =
        mode === "read" ? "read_only_access" : "access_mode_refused";
      await close("failed", state);
      return { state };
    }
    reply = await call(egress, {
      sourceId: "iol-mcp-orders",
      holderId,
      body: orderCallBody(order),
      parse: parseOrderReply,
    });
  } catch (error) {
    const code = codeOf(error);
    await close("failed", code);
    return { state: "failed", code };
  }

  switch (reply.state) {
    case "link":
      await close("link_sent", null, reply.expiresAt);
      break;
    case "rejected":
      await close("rejected", reply.messages[0]?.code ?? null);
      break;
    case "needs_declaration":
      await close("needs_declaration");
  }
  return reply;
}

const OPERATION_DAYS = 7;
const LISTED_REQUESTS = 20;

export type OrdersReading = {
  readonly requests: readonly StoredOrderRequest[];
  /** Las operaciones de la última semana en IOL, o por qué no se leyeron. */
  readonly operations: readonly IolMovement[] | null;
  readonly code: string | null;
};

/** Lo pedido por Torii y lo que IOL tiene cargado: si una orden entró, está ahí. */
export async function readOrders(
  { egress, store, now }: OrderDependencies,
  holderId: string,
): Promise<OrdersReading> {
  const requests = await store.list(holderId, LISTED_REQUESTS);
  const today = buenosAiresDay(now());
  try {
    if ((await accessMode(egress, holderId)) === "refused")
      return { requests, operations: null, code: "access_mode_refused" };
    const movements = await call(egress, {
      sourceId: "iol-mcp",
      holderId,
      body: mcpCallBody("get_activities", {
        start_date: subtractDays(today, OPERATION_DAYS),
        end_date: today,
      }),
      parse: parseMcpActivities,
    });
    return {
      requests,
      operations: movements.filter(({ kind }) => kind === "operation"),
      code: null,
    };
  } catch (error) {
    return { requests, operations: null, code: codeOf(error) };
  }
}
