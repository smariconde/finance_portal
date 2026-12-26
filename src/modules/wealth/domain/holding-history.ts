import {
  createDecimalOperations,
  ZERO,
} from "@/modules/numeric/domain/decimal-policy";

import type { IolPosition } from "./iol-account";

/**
 * Cuánto se tuvo de cada especie y entre qué fotos (`holding-history-1.0.0`,
 * `F16-07`). Un pago le toca a quien tenía el título antes de esa fecha, no a quien
 * lo tiene hoy, y una emisión que venció ya no está en la última foto.
 */
export const HOLDING_HISTORY_VERSION = "holding-history-1.0.0";

const { parseDecimal, formatDecimal } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "holding-history";

export type HoldingSpan = Pick<
  IolPosition,
  "symbol" | "type" | "assetClass" | "currency" | "parentSymbol" | "quantity"
> & {
  /** La primera y la última foto seguida con esa cantidad. */
  readonly from: string;
  readonly to: string;
};
export type HoldingHistory = {
  /** Los días con foto, en orden. */
  readonly days: readonly string[];
  readonly spans: readonly HoldingSpan[];
};

export function holdingHistoryOf(
  snapshots: readonly {
    readonly on: string;
    readonly positions: readonly IolPosition[];
  }[],
): HoldingHistory {
  const ordered = [...snapshots].sort((a, b) => a.on.localeCompare(b.on));
  const spans: HoldingSpan[] = [];
  let open = new Map<string, number>();
  for (const { on, positions } of ordered) {
    const held = new Map<string, HoldingSpan>();
    for (const row of positions) {
      const same = held.get(row.symbol);
      const quantity = formatDecimal(
        parseDecimal(row.quantity, PATH).plus(
          same === undefined ? ZERO : parseDecimal(same.quantity, PATH),
        ),
        PATH,
      );
      held.set(row.symbol, {
        symbol: row.symbol,
        type: row.type,
        assetClass: row.assetClass,
        currency: row.currency,
        parentSymbol: row.parentSymbol,
        quantity,
        from: on,
        to: on,
      });
    }
    const next = new Map<string, number>();
    for (const [symbol, span] of held) {
      const index = open.get(symbol);
      const before = index === undefined ? undefined : spans[index]!;
      if (before?.quantity === span.quantity) {
        spans[index!] = { ...before, to: on };
        next.set(symbol, index!);
      } else {
        next.set(symbol, spans.push(span) - 1);
      }
    }
    open = next;
  }
  return {
    days: ordered.map(({ on }) => on),
    spans: spans.sort(
      (a, b) => a.from.localeCompare(b.from) || (a.symbol < b.symbol ? -1 : 1),
    ),
  };
}

/** Lo que había en la última foto anterior a ese día; `null` si no hay ninguna. */
export function heldBefore(
  history: HoldingHistory,
  date: string,
): { readonly on: string; readonly spans: readonly HoldingSpan[] } | null {
  const on = history.days.filter((day) => day < date).at(-1);
  return on === undefined
    ? null
    : {
        on,
        spans: history.spans.filter((span) => span.from <= on && span.to >= on),
      };
}
