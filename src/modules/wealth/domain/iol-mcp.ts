import { z } from "zod";

import {
  exactDecimalSchema,
  failure,
  issuePath,
  readExactJson,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";
import { createDecimalOperations } from "@/modules/numeric/domain/decimal-policy";

import {
  balanceSchema,
  type IolAccountDay,
  type IolBalances,
  type IolPosition,
} from "./iol-account";
import { identified, type IolMovement } from "./iol-movements";
import { iolDateSchema, iolTextSchema } from "./iol-response";
import type { CashCurrency, RepoRate } from "./idle-cash";

/**
 * La cuenta leída por el MCP de IOL (`iol-mcp-account-1.2.0`, ADR 0093). Un
 * programa fijo llama a cinco herramientas de lectura; no hay un modelo en el
 * medio. Las formas salen del esquema que publica el servidor y de una cuenta
 * medida en `F16-01`. Cada número se lee de su texto.
 */
export const IOL_MCP_PARSER_VERSION = "iol-mcp-account-1.2.0";

export const IOL_MCP_URL = "https://mcp.invertironline.com/";

/** Las únicas que se piden; la puerta repite la lista y corta cualquier otra. */
export const IOL_MCP_TOOLS = [
  "get_access_mode",
  "get_portfolio",
  "get_aum_evolution",
  "get_activities",
  "get_caucion_rate",
] as const;
export type IolMcpTool = (typeof IOL_MCP_TOOLS)[number];

type McpArguments = Readonly<Record<string, string | number | boolean>>;

export const mcpCallBody = (tool: IolMcpTool, args: McpArguments = {}) =>
  mcpBody(tool, args);

/** El pedido de una herramienta; cuál se admite lo decide la puerta. */
export function mcpBody(tool: string, args: McpArguments): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: tool, arguments: args },
    }),
  );
}

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** El servidor contesta JSON o un stream SSE con un mensaje por `data:`. */
function messages(body: Uint8Array): readonly unknown[] {
  const whole = readExactJson(body);
  if (whole !== null) return [whole];
  return new TextDecoder()
    .decode(body)
    .split(/\r?\n\r?\n/u)
    .map((event) =>
      event
        .split(/\r?\n/u)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n"),
    )
    .filter((data) => data !== "")
    .map((data) => readExactJson(new TextEncoder().encode(data)));
}

/** El resultado de una herramienta. Un error de IOL no cita su texto. */
export function parseTool<T>(
  body: Uint8Array,
  schema: z.ZodType<T>,
): AccountParseResult<T> {
  const replies = messages(body).map(object);
  const reply = replies.find(
    (message) =>
      message !== null && ("result" in message || "error" in message),
  );
  if (!reply) return failure("not_json");
  if ("error" in reply) return failure("error_rpc");
  const result = object(reply.result);
  if (result === null) return failure("envelope_changed");
  if (result.isError === true) return failure("error_tool");
  if (!("structuredContent" in result)) return failure("envelope_changed");
  const parsed = schema.safeParse(result.structuredContent);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : failure("schema_changed", issuePath(parsed.error, "data"));
}

/**
 * Qué puede hacer el acceso, según lo que el titular eligió en IOL
 * (`iol-access-mode-1.0.0`). `confirm` («Confirmar operaciones») pide un enlace por
 * orden. En «Automático» IOL operaría sin que nadie confirme: Torii lo rechaza, igual
 * que cualquier modo que no conozca.
 */
export type IolAccessMode = "read" | "confirm" | "refused";

export function parseMcpAccessMode(
  body: Uint8Array,
): AccountParseResult<IolAccessMode> {
  return parseTool(
    body,
    z
      .object({ mode: z.string(), saved_mode: z.string() })
      .transform(({ mode, saved_mode: saved }): IolAccessMode => {
        // El de la conexión y el guardado: los dos tienen que ser conocidos.
        const known = [mode, saved].every((value) =>
          ["read_only", "manual"].includes(value),
        );
        if (!known) return "refused";
        return mode === "manual" && saved === "manual" ? "confirm" : "read";
      }),
  );
}

const { parseDecimal, formatDecimal } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "iol-mcp";

const asset = z.object({
  symbol: iolTextSchema(64).pipe(z.string().min(1)),
  description: iolTextSchema(160),
  type: iolTextSchema(64),
  currency: iolTextSchema(16),
  units_per_lot: exactDecimalSchema,
});

const position = z
  .object({
    quantity: exactDecimalSchema,
    lot_price: exactDecimalSchema,
    asset,
    valuation: exactDecimalSchema.nullable(),
    gain_amount: exactDecimalSchema.nullable(),
    parent_asset: z
      .object({ symbol: iolTextSchema(64).pipe(z.string().min(1)) })
      .nullable()
      .optional(),
    due_date: iolDateSchema.nullable().optional(),
  })
  .transform((row): IolPosition => {
    // IOL da el valor y el resultado: el costo es la resta. Sin resultado no hay
    // costo que informar, y cero es como la cartera lo lee.
    const cost =
      row.valuation === null || row.gain_amount === null
        ? "0"
        : formatDecimal(
            parseDecimal(row.valuation, PATH).minus(
              parseDecimal(row.gain_amount, PATH),
            ),
            PATH,
          );
    return {
      symbol: row.asset.symbol.toUpperCase(),
      name: row.asset.description,
      type: row.asset.type,
      assetClass: row.asset.type,
      currency: currencyCode(row.asset.currency),
      lotSize: row.asset.units_per_lot,
      quantity: row.quantity,
      price: row.lot_price,
      totalCost: cost,
      unrealizedPl: row.gain_amount ?? row.valuation ?? "0",
      parentSymbol: row.parent_asset?.symbol.toUpperCase() ?? null,
      maturityDate: row.due_date ?? null,
    };
  });

export type McpPortfolio = {
  readonly balances: IolBalances;
  readonly positions: readonly IolPosition[];
  readonly positionsArs: string;
};

/**
 * Exige los saldos de la cuenta argentina, que IOL sólo completa si se pidió ese
 * país. Su campo `country` no se lee: es un texto libre y no escribe el valor
 * que recibe.
 */
export function parseMcpPortfolio(
  body: Uint8Array,
): AccountParseResult<McpPortfolio> {
  return parseTool(
    body,
    z
      .object({
        currency: z.literal("ARS"),
        portfolio_valuation: exactDecimalSchema,
        balances: z.object({ arg_ars: balanceSchema, arg_usd: balanceSchema }),
        positions: z.array(position).max(2_000),
      })
      .transform((value) => ({
        balances: {
          ars: value.balances.arg_ars,
          usd: value.balances.arg_usd,
        },
        positions: value.positions,
        positionsArs: value.portfolio_valuation,
      })),
  );
}

const snapshot = z.object({
  client_id: exactDecimalSchema.pipe(z.string().regex(/^[1-9]\d{0,15}$/u)),
  date: iolDateSchema,
  valuation_ars: exactDecimalSchema,
  valuation_mep: exactDecimalSchema,
  valuation_ccl: exactDecimalSchema,
  exchange_rate_mep: exactDecimalSchema,
  exchange_rate_ccl: exactDecimalSchema,
  daily_deposit_ars: exactDecimalSchema,
  daily_deposit_usd: exactDecimalSchema,
  daily_withdrawal_ars: exactDecimalSchema,
  daily_withdrawal_usd: exactDecimalSchema,
  has_caution_tomadora: z.boolean(),
});

export type McpHistory = {
  /** El número de cliente de IOL: sólo para su HMAC, no se guarda. */
  readonly clientId: string | null;
  readonly days: readonly IolAccountDay[];
};

/** Un día repetido o dos clientes en una respuesta se rechazan. */
export function parseMcpHistory(
  body: Uint8Array,
): AccountParseResult<McpHistory> {
  return parseTool(
    body,
    z
      .object({ snapshots: z.array(snapshot).max(800) })
      .refine(
        ({ snapshots }) =>
          new Set(snapshots.map(({ date }) => date)).size ===
            snapshots.length &&
          new Set(snapshots.map((row) => row.client_id)).size <= 1,
        { path: ["snapshots"] },
      )
      .transform(({ snapshots }) => ({
        clientId: snapshots[0]?.client_id ?? null,
        days: snapshots.map((row) => ({
          date: row.date,
          equityArs: row.valuation_ars,
          equityMep: row.valuation_mep,
          equityCcl: row.valuation_ccl,
          mep: row.exchange_rate_mep,
          ccl: row.exchange_rate_ccl,
          depositsArs: row.daily_deposit_ars,
          depositsUsd: row.daily_deposit_usd,
          withdrawalsArs: row.daily_withdrawal_ars,
          withdrawalsUsd: row.daily_withdrawal_usd,
          pledged: row.has_caution_tomadora,
        })),
      })),
  );
}

const id = exactDecimalSchema.pipe(z.string().regex(/^\d{1,20}$/u));
const ticket = z
  .string()
  .max(64)
  .nullable()
  .transform((value) =>
    value === null || !/^[A-Za-z0-9_.:-]+$/u.test(value) || /^0+$/u.test(value)
      ? null
      : value,
  );

/** El MCP no informa comisión ni IVA: quedan nulos, no en cero. */
const activity = z
  .object({
    movement_account_id: id,
    ticket_id: ticket,
    account_type: iolTextSchema(32),
    movement_type_name: iolTextSchema(64),
    trade_date: iolDateSchema,
    settlement_date: iolDateSchema.nullable(),
    asset_quantity: exactDecimalSchema.nullable(),
    currency_short: iolTextSchema(16),
    asset_price: exactDecimalSchema.nullable(),
    amount: exactDecimalSchema,
    status: iolTextSchema(32),
  })
  .transform((row): IolMovement => ({
    kind: "activity",
    externalId: row.movement_account_id,
    ticketId: row.ticket_id,
    on: row.trade_date,
    settlesOn: row.settlement_date,
    type: row.movement_type_name,
    status: row.status,
    currency: currencyCode(row.currency_short),
    accountType: row.account_type,
    symbol: null,
    description: null,
    quantity: row.asset_quantity,
    price: row.asset_price,
    amount: row.amount,
    fees: null,
  }));

/**
 * Lo que la orden no dice, IOL lo manda como un cero literal: una compra pedida
 * por monto llega con cantidad y precio en cero. Ninguno puede valer cero en una
 * orden, así que ese cero es un dato ausente.
 */
const orderedDecimal = exactDecimalSchema
  .nullable()
  .transform((value) => (value === "0" ? null : value));

/** La operación no trae boleto: no se puede unir por ahí a su movimiento. */
const operation = z
  .object({
    transaction_id: id,
    order_date: iolDateSchema,
    type: iolTextSchema(64),
    status: iolTextSchema(32),
    symbol: iolTextSchema(64),
    description: iolTextSchema(200).nullable(),
    currency: iolTextSchema(16),
    quantity: orderedDecimal,
    price: orderedDecimal,
    amount: orderedDecimal,
  })
  .transform((row): IolMovement => ({
    kind: "operation",
    externalId: row.transaction_id,
    ticketId: null,
    on: row.order_date,
    settlesOn: null,
    type: row.type,
    status: row.status,
    currency: currencyCode(row.currency),
    accountType: null,
    symbol: row.symbol === "" ? null : row.symbol.toUpperCase(),
    description: row.description,
    quantity: row.quantity,
    price: row.price,
    amount: row.amount,
    fees: null,
  }));

function currencyCode(text: string): string {
  const code = text.toUpperCase();
  if (code === "AR$" || code === "$") return "ARS";
  if (code === "US$" || code === "U$S") return "USD";
  return code;
}

export function parseMcpActivities(
  body: Uint8Array,
): AccountParseResult<readonly IolMovement[]> {
  const parsed = parseTool(
    body,
    z.object({
      movements: z.array(activity).max(20_000),
      operations: z.array(operation).max(20_000),
    }),
  );
  if (!parsed.ok) return parsed;
  return {
    ok: true,
    value: [
      ...identified(parsed.value.movements),
      ...identified(parsed.value.operations),
    ],
  };
}

/**
 * La tasa colocadora de un plazo (`iol-mcp-repo-1.0.0`, `F16-08`). IOL no publica
 * la forma de esta respuesta: se espera la de su lista de plazos. Un vencimiento
 * que no es el pedido se rechaza, y una tasa en pesos menor a 1 % también: sería una
 * fracción y no un porcentaje.
 */
export const IOL_MCP_REPO_PARSER_VERSION = "iol-mcp-repo-1.0.0";

const repoRow = z.object({
  days: exactDecimalSchema.pipe(z.string().regex(/^[1-9]\d{0,2}$/u)),
  due_date: iolDateSchema,
  rate: exactDecimalSchema.nullable(),
});

export function parseMcpRepoRate(
  body: Uint8Array,
  asked: {
    readonly currency: CashCurrency;
    readonly days: number;
    readonly dueOn: string;
    readonly capturedAt: string;
  },
): AccountParseResult<RepoRate> {
  const parsed = parseTool(
    body,
    z.union([
      repoRow,
      z.object({ result: repoRow }).transform((v) => v.result),
    ]),
  );
  if (!parsed.ok) return parsed;
  const { days, due_date: dueOn, rate } = parsed.value;
  if (Number(days) !== asked.days || dueOn !== asked.dueOn) {
    return failure("repo_term_mismatch");
  }
  // Un cero es que nadie ofrece, no una tasa.
  const known = rate === null || Number(rate) === 0 ? null : rate;
  if (
    known !== null &&
    (Number(known) < (asked.currency === "ARS" ? 1 : 0) || Number(known) > 500)
  ) {
    return failure("repo_rate_out_of_range");
  }
  return { ok: true, value: { ...asked, rate: known } };
}

const sameThing = (row: IolMovement) =>
  [
    row.kind,
    row.on,
    row.currency,
    row.symbol ?? "",
    // Hasta `iol-mcp-account-1.1.0` lo ausente se guardó como cero.
    row.amount ?? "0",
    row.quantity ?? "0",
  ].join("|");

/**
 * Lo que ya se guardó por la API conserva su identidad y su comisión
 * (`iol-movement-adoption-1.0.0`). Las dos puertas pueden numerar distinto la
 * misma fila; sin esto, el cambio de puerta la daría de baja y la volvería a
 * cargar sin comisión. Sólo se emparejan filas con el mismo día, moneda, símbolo,
 * importe y cantidad, de a una.
 */
export const MOVEMENT_ADOPTION_VERSION = "iol-movement-adoption-1.0.0";

export function adoptStoredMovements(
  fetched: readonly IolMovement[],
  stored: readonly IolMovement[],
): readonly IolMovement[] {
  const keyOf = (row: IolMovement) => `${row.kind}:${row.externalId}`;
  const own = new Map(stored.map((row) => [keyOf(row), row]));
  // Una identidad que la respuesta también trae no se le presta a otra fila.
  const arrived = new Set(fetched.map(keyOf));
  const free = new Map<string, IolMovement[]>();
  for (const row of stored) {
    if (arrived.has(keyOf(row))) continue;
    free.set(sameThing(row), [...(free.get(sameThing(row)) ?? []), row]);
  }
  return fetched.map((row) => {
    const same = own.get(keyOf(row));
    const match =
      same === undefined
        ? free.get(sameThing(row))?.shift()
        : sameThing(same) === sameThing(row)
          ? same
          : undefined;
    return match === undefined
      ? row
      : {
          ...row,
          externalId: match.externalId,
          fees: match.fees,
          ticketId: row.ticketId ?? match.ticketId,
        };
  });
}
