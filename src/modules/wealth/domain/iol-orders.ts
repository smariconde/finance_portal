import { z } from "zod";

import {
  failure,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";

import { IOL_MCP_ORIGIN } from "./iol-mcp-auth";
import { mcpBody, parseTool } from "./iol-mcp";

/**
 * Una orden pedida por el agente del owner (`iol-orders-1.0.0`, `F16-13`, ADR 0093).
 * Torii la valida en IOL y devuelve el enlace donde el titular la confirma, en la
 * página de IOL. **Nada de acá manda una orden**: con la cuenta en «Confirmar
 * operaciones», IOL ni siquiera ofrece esas herramientas. Medido el 2026-12-28 con
 * `validate_order`: enlace de un uso que vence a los tres minutos, y el rechazo por
 * saldo. La caución y los fondos usan la misma respuesta según su descripción.
 */
export const IOL_ORDERS_VERSION = "iol-orders-1.0.0";

/** Las únicas que admite la puerta `iol-mcp-orders`. Todas validan. */
export const IOL_ORDER_TOOLS = [
  "validate_order",
  "validate_caucion",
  "validate_fci_subscription",
  "validate_fci_redemption",
] as const;
export type IolOrderTool = (typeof IOL_ORDER_TOOLS)[number];

const positive = z.number().positive().max(1e12);
const symbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9._-]{0,23}$/u)
  .describe("El símbolo como lo publica IOL.");

/** Lo que se puede pedir. Sin stops, sin tomar caución y sin cancelar. */
export const orderRequestSchema = z.discriminatedUnion("kind", [
  z
    .strictObject({
      kind: z.literal("order"),
      side: z.enum(["buy", "sell"]),
      symbol,
      market: z.enum(["BCBA", "NYSE", "NASDAQ", "AMEX"]).default("BCBA"),
      type: z.enum(["limit", "market"]),
      settlement: z
        .enum(["t0", "t1"])
        .describe("t0, contado inmediato; t1, 24 horas."),
      quantity: positive.optional(),
      amount: positive
        .optional()
        .describe("En lugar de quantity, en la moneda de la especie."),
      limitPrice: positive.optional().describe("Obligatorio con type limit."),
    })
    .refine(
      ({ quantity, amount }) =>
        (quantity === undefined) !== (amount === undefined),
      { path: ["quantity"], message: "Va quantity o amount, uno solo." },
    )
    .refine(
      ({ type, limitPrice }) =>
        (type === "limit") === (limitPrice !== undefined),
      {
        path: ["limitPrice"],
        message: "limitPrice va sólo con type limit, y ahí es obligatorio.",
      },
    ),
  z.strictObject({
    kind: z.literal("repo").describe("Colocar plata en caución."),
    currency: z.enum(["ARS", "USD"]),
    amount: positive,
    days: z.number().int().min(1).max(120),
    minimumRate: z
      .number()
      .positive()
      .max(500)
      .optional()
      .describe("TNA mínima en por ciento; sin ella, la del mercado."),
  }),
  z.strictObject({
    kind: z.literal("fund_subscription"),
    symbol,
    amount: positive,
  }),
  z
    .strictObject({
      kind: z.literal("fund_redemption"),
      symbol,
      quantity: positive.optional().describe("Cuotapartes."),
      all: z.literal(true).optional().describe("Rescatar todo."),
    })
    .refine(
      ({ quantity, all }) => (quantity === undefined) !== (all === undefined),
      {
        path: ["quantity"],
        message: "Va quantity o all, uno solo.",
      },
    ),
]);
export type OrderRequest = z.output<typeof orderRequestSchema>;
export type OrderKind = OrderRequest["kind"];

/** El pedido como lo espera IOL. Nunca manda `rationale`: es para su analítica. */
export function orderCallBody(order: OrderRequest): Uint8Array {
  switch (order.kind) {
    case "order":
      return mcpBody("validate_order", {
        asset: order.symbol,
        market: order.market,
        side: order.side,
        type: order.type,
        settlement_term: order.settlement,
        ...(order.quantity === undefined ? {} : { quantity: order.quantity }),
        ...(order.amount === undefined ? {} : { amount: order.amount }),
        ...(order.limitPrice === undefined
          ? {}
          : { limit_price: order.limitPrice }),
      });
    case "repo":
      return mcpBody("validate_caucion", {
        amount: order.amount,
        days: order.days,
        currency: order.currency,
        caucion_type: "colocadora",
        ...(order.minimumRate === undefined ? {} : { rate: order.minimumRate }),
      });
    case "fund_subscription":
      return mcpBody("validate_fci_subscription", {
        asset: order.symbol,
        amount: order.amount,
      });
    case "fund_redemption":
      return mcpBody("validate_fci_redemption", {
        asset: order.symbol,
        ...(order.quantity === undefined
          ? { is_total: true }
          : { quantity: order.quantity }),
      });
  }
}

export type OrderNotice = {
  readonly code: string | null;
  readonly text: string;
};

export type OrderReply =
  | {
      readonly state: "link";
      readonly link: string;
      readonly expiresAt: string;
      readonly warnings: readonly OrderNotice[];
    }
  | { readonly state: "rejected"; readonly messages: readonly OrderNotice[] }
  | { readonly state: "needs_declaration"; readonly message: string };

/** Texto de IOL: un dato para mostrar, acotado y sin caracteres de control. */
const text = z.string().transform((value) =>
  value
    .replace(/\p{Cc}+/gu, " ")
    .trim()
    .slice(0, 400),
);
const code = z
  .string()
  .nullish()
  .transform((value) =>
    value != null && /^[A-Za-z0-9_.-]{1,40}$/u.test(value) ? value : null,
  );
const notice = z.union([
  text.transform((value): OrderNotice => ({ code: null, text: value })),
  z.object({ code, message: text }).transform((value): OrderNotice => ({
    code: value.code,
    text: value.message,
  })),
]);
const notices = z.array(notice).max(20);

/**
 * Sólo una página de confirmación de IOL. La de `/settings/` cambia el modo de la
 * cuenta: nunca se entrega como si fuera una orden.
 */
const confirmationLink = z.string().refine((value) => {
  const prefix = `${IOL_MCP_ORIGIN}/confirm/`;
  return (
    value.startsWith(prefix) &&
    /^[\w.~-]{8,256}$/u.test(value.slice(prefix.length))
  );
});

const reply = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("requires_confirmation"),
    confirmation_url: confirmationLink,
    expires_at: z.iso.datetime({ offset: true }),
    warnings: notices.nullish(),
  }),
  z.object({ status: z.literal("rejected"), messages: notices }),
  z.object({ status: z.literal("requires_ddjj"), message: text }),
  z.object({ status: z.literal("validated") }),
]);

/** Una validación sin enlace no sirve: Torii no puede mandar esa orden. */
export function parseOrderReply(
  body: Uint8Array,
): AccountParseResult<OrderReply> {
  const parsed = parseTool(
    body,
    z.union([
      reply,
      z.object({ result: reply }).transform((value) => value.result),
    ]),
  );
  if (!parsed.ok) return parsed;
  const { value } = parsed;
  switch (value.status) {
    case "requires_confirmation":
      return {
        ok: true,
        value: {
          state: "link",
          link: value.confirmation_url,
          expiresAt: new Date(value.expires_at).toISOString(),
          warnings: value.warnings ?? [],
        },
      };
    case "rejected":
      return {
        ok: true,
        value: { state: "rejected", messages: value.messages },
      };
    case "requires_ddjj":
      return {
        ok: true,
        value: { state: "needs_declaration", message: value.message },
      };
    case "validated":
      return failure("validated_without_link");
  }
}
