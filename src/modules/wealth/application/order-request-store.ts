import type {
  OrderKind,
  OrderRequest,
} from "@/modules/wealth/domain/iol-orders";

/**
 * Lo que el agente pidió validar (`F16-13`). El enlace nunca se guarda: quien lo
 * tiene confirma la orden.
 */
export const ORDER_REQUEST_STATUSES = [
  "asked",
  "link_sent",
  "rejected",
  "needs_declaration",
  "failed",
] as const;
export type OrderRequestStatus = (typeof ORDER_REQUEST_STATUSES)[number];

export type StoredOrderRequest = {
  readonly requestId: string;
  readonly holderId: string;
  readonly kind: OrderKind;
  readonly order: OrderRequest;
  readonly status: OrderRequestStatus;
  readonly code: string | null;
  readonly requestedAt: string;
  readonly answeredAt: string | null;
  readonly linkExpiresAt: string | null;
};

export type OpenOrderResult =
  | { readonly state: "opened" }
  /** El titular apagó el permiso o se borró entre la lectura y este pedido. */
  | { readonly state: "not_allowed" }
  /** Ese identificador ya se usó: no se vuelve a pedir nada. */
  | { readonly state: "known"; readonly request: StoredOrderRequest }
  /** La misma orden tiene un enlace que todavía se puede confirmar. */
  | { readonly state: "link_open"; readonly request: StoredOrderRequest };

export type OrderAnswer = {
  readonly status: Exclude<OrderRequestStatus, "asked">;
  readonly code: string | null;
  readonly linkExpiresAt: string | null;
};

export interface OrderRequestStore {
  /** Anota el pedido **antes** de llamar a IOL, de a uno por titular. */
  open(input: {
    readonly requestId: string;
    readonly holderId: string;
    readonly order: OrderRequest;
    readonly now: string;
  }): Promise<OpenOrderResult>;
  answer(requestId: string, answer: OrderAnswer, now: string): Promise<void>;
  /** Los últimos de un titular, del más nuevo al más viejo. */
  list(holderId: string, limit: number): Promise<readonly StoredOrderRequest[]>;
}

/** Un pedido sin respuesta pudo dejar un enlace: IOL los vence a los tres minutos. */
export const UNANSWERED_LINK_MS = 4 * 60_000;

/** ¿Alguien podría confirmar todavía ese pedido? */
export function linkMayBeOpen(
  request: Pick<StoredOrderRequest, "status" | "requestedAt" | "linkExpiresAt">,
  now: string,
): boolean {
  if (request.status === "link_sent" && request.linkExpiresAt !== null)
    return Date.parse(request.linkExpiresAt) > Date.parse(now);
  return (
    request.status === "asked" &&
    Date.parse(request.requestedAt) + UNANSWERED_LINK_MS > Date.parse(now)
  );
}
