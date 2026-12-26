import {
  createDecimalOperations,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";

import type { IolMovement } from "./iol-movements";

/**
 * Qué pasó con un cobro (`cash-reuse-1.0.0`, `F16-07`). La plata de una cuenta no
 * lleva etiqueta, así que hace falta una regla: una compra o un retiro posterior en
 * esa moneda usa primero lo cobrado, empezando por lo más viejo. Lo que queda no
 * puede ser más que el saldo de hoy.
 */
export const CASH_REUSE_VERSION = "cash-reuse-1.0.0";

const { parseDecimal, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "cash-reuse";
const parse = (value: string) => parseDecimal(value, PATH);
const min = (a: Dec, b: Dec) => (a.lessThan(b) ? a : b);

export type CashReuse = {
  readonly invested: string;
  readonly withdrawn: string;
  /** Lo que sigue en la cuenta. */
  readonly idle: string;
  /** Salió de la cuenta y ningún movimiento leído lo explica. */
  readonly unexplained: string;
};

/**
 * El tipo de un movimiento de cuenta, como lo abrevia IOL: `Comp`, `Ext`, `P D`.
 * Un débito y el cargo de un cobro no son una inversión.
 */
function useOf(row: IolMovement): "invested" | "withdrawn" | null {
  if (row.kind !== "activity" || !row.amount?.startsWith("-")) return null;
  if (isCancelled(row)) return null;
  const type = row.type.trim().toLowerCase();
  if (/^ext/u.test(type)) return "withdrawn";
  return /^(?:p[\s_]|pago|deb|déb)/u.test(type) ? null : "invested";
}

export const isCancelled = (row: Pick<IolMovement, "status">) =>
  /cancel|anulad|rechaz|reject/iu.test(row.status);

export function cashReuse(input: {
  /** Los cobros de una cuenta en una moneda. */
  readonly collections: readonly {
    readonly key: string;
    readonly on: string;
    readonly amount: string;
  }[];
  readonly movements: readonly IolMovement[];
  readonly currency: string;
  readonly balance: string;
}): ReadonlyMap<string, CashReuse> {
  const queue = [...input.collections]
    .sort((a, b) => a.on.localeCompare(b.on) || a.key.localeCompare(b.key))
    .map((row) => ({
      ...row,
      left: parse(row.amount),
      invested: ZERO,
      withdrawn: ZERO,
    }));
  const uses = input.movements
    .flatMap((row) => {
      const use = row.currency === input.currency ? useOf(row) : null;
      return use === null
        ? []
        : [{ use, on: row.on, amount: parse(row.amount!).abs() }];
    })
    .sort((a, b) => a.on.localeCompare(b.on));
  for (const { use, on, amount } of uses) {
    let left = amount;
    for (const row of queue) {
      if (row.on > on || !left.greaterThan(ZERO)) break;
      const taken = min(row.left, left);
      row.left = row.left.minus(taken);
      row[use] = row[use].plus(taken);
      left = left.minus(taken);
    }
  }
  // Si el saldo no alcanza, lo que falta es de lo más viejo.
  let balance = parse(input.balance);
  if (balance.lessThan(ZERO)) balance = ZERO;
  const cents = (value: Dec) => toFixedScale(value, 2, PATH);
  return new Map(
    [...queue].reverse().map((row): [string, CashReuse] => {
      const idle = min(row.left, balance);
      balance = balance.minus(idle);
      return [
        row.key,
        {
          invested: cents(row.invested),
          withdrawn: cents(row.withdrawn),
          idle: cents(idle),
          unexplained: cents(row.left.minus(idle)),
        },
      ];
    }),
  );
}
