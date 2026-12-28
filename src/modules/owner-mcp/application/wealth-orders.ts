import type { StoredOrderRequest } from "@/modules/wealth/application/order-request-store";
import type {
  OrderResult,
  OrdersReading,
} from "@/modules/wealth/application/order-service";
import type { OrderRequest } from "@/modules/wealth/domain/iol-orders";

import { EngineError, type RequestOrderInput } from "../domain/engine-inputs";
import type { WealthHolderAccess } from "./wealth-datasets";
import { HOLDER_PERMISSION_OFF, wealthUnavailable } from "./wealth-records";

/**
 * `request_order` y `list_orders` (`F16-13`, ADR 0093): lo que el agente del owner
 * puede pedir sobre una cuenta. Torii la valida en IOL y devuelve el enlace; la orden
 * sale cuando el titular la confirma en la página de IOL.
 */
export type OrderAccount = WealthHolderAccess & { readonly holderId: string };

export type AssistantOrders = {
  readonly accounts: () => Promise<readonly OrderAccount[]>;
  /** Si las fuentes de IOL pueden salir. */
  readonly canSend: () => boolean;
  readonly request: (input: {
    readonly requestId: string;
    readonly holderId: string;
    readonly order: OrderRequest;
  }) => Promise<OrderResult>;
  readonly list: (holderId: string) => Promise<OrdersReading>;
};

async function accountOf(
  orders: AssistantOrders | null,
  label: string,
): Promise<{ readonly orders: AssistantOrders; readonly holderId: string }> {
  if (orders === null || !orders.canSend()) throw wealthUnavailable();
  const accounts = await orders.accounts();
  const account = accounts.find((candidate) => candidate.label === label);
  const usable = accounts.filter(
    ({ allowed, connection }) => allowed && connection === "connected",
  );
  const valid = usable.map((candidate) => candidate.label);
  if (account === undefined)
    throw new EngineError({
      code: "not_found",
      message: "No hay un titular con ese nombre.",
      valid,
      fix: "Usá Titular A, Titular B…, como salen en wealth_positions.",
    });
  if (!account.allowed)
    throw new EngineError({
      code: HOLDER_PERMISSION_OFF,
      message: "Ese titular no le dio permiso al asistente.",
      valid,
      fix: "Decile al owner que ese titular lo prende en Configuración → Patrimonio.",
    });
  if (account.connection !== "connected")
    throw new EngineError({
      code: "not_connected",
      message: "Esa cuenta no está conectada con IOL.",
      valid,
      fix: "Decile al owner que la conecte en Configuración → Patrimonio.",
    });
  return { orders, holderId: account.holderId };
}

/** Sin el identificador interno del titular. */
const visible = (request: StoredOrderRequest) => ({
  requestId: request.requestId,
  order: request.order,
  status: request.status,
  code: request.code,
  requestedAt: request.requestedAt,
  linkExpiresAt: request.linkExpiresAt,
});

const NEXT_STEP: Record<OrderResult["state"], string> = {
  link: "Pasale el enlace al titular ya: vence en minutos y sirve una vez. La orden sale sólo si la confirma ahí. No lo abras vos. Después, list_orders dice si IOL la tiene.",
  rejected:
    "IOL no la aceptó: contá sus mensajes. No hay ninguna orden cargada.",
  needs_declaration:
    "IOL pide una declaración jurada: el titular la acepta en la app o la web de IOL. No la aceptes por él.",
  already_requested:
    "Ese requestId ya se usó: no se volvió a pedir. previous dice qué pasó. El enlace no se guarda; si venció sin confirmarse, pedila de nuevo con otro requestId.",
  link_open:
    "Hay un enlace vigente para esta misma orden: confirmar dos la duplicaría. Esperá a linkExpiresAt, mirá list_orders y recién ahí pedí otro.",
  request_id_reused:
    "Ese requestId es de otro pedido. Usá uno nuevo por cada orden.",
  not_allowed: "Ese titular apagó el permiso del asistente.",
  read_only_access:
    "La cuenta está en sólo lectura: el titular elige «Confirmar operaciones» en la página de IOL. Mientras tanto no se puede operar.",
  access_mode_refused:
    "La cuenta está en «Automático» o en un modo que Torii no conoce: Torii opera sólo con «Confirmar operaciones».",
  failed:
    "IOL no dio una respuesta que sirva y no se reintentó. Validar no manda la orden; si llegó a crearse un enlace, nadie lo vio y vence solo. Mirá list_orders antes de pedirla otra vez, con otro requestId.",
};

export async function requestOrderFor(
  orders: AssistantOrders | null,
  input: RequestOrderInput,
) {
  const account = await accountOf(orders, input.holder);
  const result = await account.orders.request({
    requestId: input.requestId,
    holderId: account.holderId,
    order: input.order,
  });
  return {
    holder: input.holder,
    requestId: input.requestId,
    order: input.order,
    ...result,
    ...("previous" in result ? { previous: visible(result.previous) } : {}),
    nextStep: NEXT_STEP[result.state],
  };
}

const SHOWN_OPERATIONS = 50;

export async function listOrdersFor(
  orders: AssistantOrders | null,
  holder: string,
) {
  const account = await accountOf(orders, holder);
  const { requests, operations, code } = await account.orders.list(
    account.holderId,
  );
  const recent = operations?.toSorted((a, b) => (a.on < b.on ? 1 : -1)) ?? null;
  return {
    holder,
    requests: requests.map(visible),
    operations:
      recent?.slice(0, SHOWN_OPERATIONS).map((row) => ({
        // La identidad guardada es el ID más su día.
        operationId: row.externalId.split("@")[0],
        on: row.on,
        type: row.type,
        status: row.status,
        symbol: row.symbol,
        currency: row.currency,
        quantity: row.quantity,
        price: row.price,
        amount: row.amount,
      })) ?? null,
    operationsOmitted: Math.max(0, (recent?.length ?? 0) - SHOWN_OPERATIONS),
    operationsError: code,
    note: "requests es lo que Torii pidió validar, y link_sent no dice que se haya confirmado. operations es lo que IOL tiene cargado en los últimos siete días, por cualquier vía; quantity, price y amount son los pedidos, no los ejecutados.",
  };
}
