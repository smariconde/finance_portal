import { z } from "zod";

import {
  exactDecimalSchema,
  type AccountParseResult,
} from "@/modules/account-security/domain/exact-response";
import { computeContentHash } from "@/modules/ingestion/domain/content-hash";

import { iolDateSchema, iolTextSchema, parseIolData } from "./iol-response";

/**
 * Movimientos y operaciones de una cuenta de IOL (`iol-movements-1.1.0`). El
 * movimiento trae la plata, las comisiones y ningún símbolo; la operación trae
 * el símbolo. Se guardan los dos y se unen por `ticketId`. Un tipo que no se
 * conoce se guarda como vino.
 *
 * El ID de IOL no alcanza para identificar una fila: en una cuenta real se
 * repite con contenidos distintos. La identidad es ID y día, y un ordinal si
 * ese día se repite.
 */
export const IOL_MOVEMENTS_PARSER_VERSION = "iol-movements-1.1.0";

/** Deja lugar para el día y el ordinal en los 64 caracteres de la columna. */
const id = z.string().regex(/^[A-Za-z0-9_.:-]{1,48}$/u);
/** Un movimiento sin boleto puede traer el campo vacío o en cero. */
const ticket = z
  .string()
  .max(64)
  .nullable()
  .transform((value) =>
    value === null || !/^[A-Za-z0-9_.:-]+$/u.test(value) || /^0+$/u.test(value)
      ? null
      : value,
  );
const unit = z.object({
  qty: exactDecimalSchema,
  price: exactDecimalSchema,
  amount: exactDecimalSchema,
});

const activity = z
  .object({
    id,
    ticket_id: ticket,
    activity_type: iolTextSchema(64),
    account_type: iolTextSchema(32),
    trade_date: iolDateSchema,
    settlement_date: iolDateSchema.nullable(),
    qty: exactDecimalSchema,
    price: exactDecimalSchema,
    currency: iolTextSchema(16),
    net_amount: exactDecimalSchema,
    fees: z.object({
      commission: exactDecimalSchema,
      vat: exactDecimalSchema,
      other: exactDecimalSchema,
    }),
    status: iolTextSchema(32),
  })
  .transform((row) => ({
    kind: "activity" as const,
    externalId: row.id,
    ticketId: row.ticket_id,
    on: row.trade_date,
    settlesOn: row.settlement_date,
    type: row.activity_type,
    status: row.status,
    currency: row.currency.toUpperCase(),
    accountType: row.account_type,
    symbol: null,
    description: null,
    quantity: row.qty,
    price: row.price,
    amount: row.net_amount,
    fees: row.fees,
  }));

const operation = z
  .object({
    order_id: id,
    ticket_id: ticket,
    order_date: iolDateSchema,
    execution_date: iolDateSchema.nullable(),
    type: iolTextSchema(64),
    status: iolTextSchema(32),
    symbol: iolTextSchema(64),
    description: iolTextSchema(200),
    currency: iolTextSchema(16),
    executed: unit,
  })
  .transform((row) => ({
    kind: "operation" as const,
    externalId: row.order_id,
    ticketId: row.ticket_id,
    on: row.order_date,
    settlesOn: row.execution_date,
    type: row.type,
    status: row.status,
    currency: row.currency.toUpperCase(),
    accountType: null,
    symbol: row.symbol === "" ? null : row.symbol.toUpperCase(),
    description: row.description,
    quantity: row.executed.qty,
    price: row.executed.price,
    amount: row.executed.amount,
    fees: null,
  }));

export type IolMovement = {
  readonly kind: "activity" | "operation";
  readonly externalId: string;
  readonly ticketId: string | null;
  readonly on: string;
  readonly settlesOn: string | null;
  readonly type: string;
  readonly status: string;
  readonly currency: string;
  readonly accountType: string | null;
  readonly symbol: string | null;
  readonly description: string | null;
  readonly quantity: string;
  readonly price: string;
  readonly amount: string;
  readonly fees: {
    readonly commission: string;
    readonly vat: string;
    readonly other: string;
  } | null;
};

const list = <Row extends z.ZodType<IolMovement>>(row: Row) =>
  z.array(row).max(20_000);

/** Lo que no cambia al liquidar: ordena las filas que comparten ID y día. */
const stableOrder = (row: IolMovement) =>
  [
    row.type,
    row.currency,
    row.accountType ?? "",
    row.symbol ?? "",
    row.ticketId ?? "",
    row.quantity,
    row.price,
    row.amount,
  ].join("|");

/**
 * Le da identidad a cada fila. El día va siempre, no sólo si el ID se repite: así
 * una ventana más corta, que ve una sola de las filas, llega a la misma clave.
 * Dos copias idénticas son una, salvo que el ID sea puro cero y no diga nada.
 */
function identified(
  parsed: AccountParseResult<IolMovement[]>,
): AccountParseResult<readonly IolMovement[]> {
  if (!parsed.ok) return parsed;
  const groups = new Map<string, IolMovement[]>();
  for (const row of parsed.value) {
    const key = `${row.externalId}@${row.on}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const rows = [...groups].flatMap(([key, group]) => {
    const seen = new Set<string>();
    return group
      .filter((row) => {
        if (/^0+$/u.test(row.externalId)) return true;
        const hash = movementHash(row);
        if (seen.has(hash)) return false;
        seen.add(hash);
        return true;
      })
      .map((row) => ({ row, order: stableOrder(row) }))
      .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
      .map(({ row }, index) => ({
        ...row,
        externalId: index === 0 ? key : `${key}:${index + 1}`,
      }));
  });
  return { ok: true, value: rows };
}

export function parseIolActivities(
  body: Uint8Array,
): AccountParseResult<readonly IolMovement[]> {
  return identified(parseIolData(body, list(activity)));
}

export function parseIolOperations(
  body: Uint8Array,
): AccountParseResult<readonly IolMovement[]> {
  return identified(parseIolData(body, list(operation)));
}

export function movementHash(movement: IolMovement): string {
  return computeContentHash({
    version: IOL_MOVEMENTS_PARSER_VERSION,
    movement,
  });
}
export const movementKey = (row: {
  readonly kind: string;
  readonly externalId: string;
}) => `${row.kind}:${row.externalId}`;

export type StoredMovement = {
  readonly movement: IolMovement;
  readonly revision: number;
  readonly state: "recorded" | "withdrawn";
  readonly contentHash: string;
};

export type MovementPlan = {
  readonly revisions: readonly StoredMovement[];
  readonly inserted: number;
  readonly revised: number;
  readonly withdrawn: number;
  readonly unchanged: number;
  /** Más de un décimo de lo comparado dejó de venir: no se escribe nada. */
  readonly massWithdrawal: boolean;
};

/**
 * Qué escribir (`wealth-movement-revisions-1.0.0`). Un contenido distinto es una
 * revisión nueva; lo que deja de venir dentro de la ventana queda `withdrawn`.
 * Que muchos cambien es normal —liquidan juntos—, así que sólo las bajas en masa
 * frenan la corrida.
 */
export const MOVEMENT_REVISIONS_VERSION = "wealth-movement-revisions-1.0.0";

export function planMovementRevisions(input: {
  readonly stored: readonly StoredMovement[];
  readonly fetched: readonly IolMovement[];
  readonly from: string;
  readonly to: string;
}): MovementPlan {
  const current = new Map(
    input.stored.map((row) => [movementKey(row.movement), row]),
  );
  const seen = new Set<string>();
  const revisions: StoredMovement[] = [];
  let inserted = 0;
  let revised = 0;
  let unchanged = 0;

  for (const movement of input.fetched) {
    const key = movementKey(movement);
    if (seen.has(key)) continue;
    seen.add(key);
    const contentHash = movementHash(movement);
    const previous = current.get(key);
    if (
      previous !== undefined &&
      previous.state === "recorded" &&
      previous.contentHash === contentHash
    ) {
      unchanged += 1;
      continue;
    }
    if (previous === undefined) inserted += 1;
    else revised += 1;
    revisions.push({
      movement,
      revision: (previous?.revision ?? 0) + 1,
      state: "recorded",
      contentHash,
    });
  }

  let compared = 0;
  let withdrawn = 0;
  for (const row of input.stored) {
    if (
      row.state !== "recorded" ||
      row.movement.on < input.from ||
      row.movement.on > input.to
    ) {
      continue;
    }
    compared += 1;
    if (seen.has(movementKey(row.movement))) continue;
    withdrawn += 1;
    revisions.push({ ...row, revision: row.revision + 1, state: "withdrawn" });
  }

  return {
    revisions,
    inserted,
    revised,
    withdrawn,
    unchanged,
    massWithdrawal: compared >= 10 && withdrawn * 10 > compared,
  };
}
