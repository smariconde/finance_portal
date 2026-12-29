import {
  createDecimalOperations,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import type { MovementCurrency, SavingsMovement } from "./savings-history";
import type { SavingsPortfolioReading } from "./savings-reading";

/**
 * Qué fue cada movimiento de Balanz (`savings-operations-1.0.0`, ADR 0094, Decisión 4).
 * Las reglas salen de la cuenta medida:
 *
 * - Una operación en dólares son dos filas con el mismo boleto: la operación y, en
 *   pesos y con precio `-1`, sus gastos. Se muestran juntas y la cantidad cuenta una vez.
 * - Un dividendo o una renta vienen igual: lo cobrado, y sus gastos en pesos.
 * - Un aporte es un «Recibo de Cobro» sin especie; un retiro, un «Comprobante de Pago».
 * - Lo que no se reconoce queda como `unknown`, con su texto, y no entra en una suma.
 */
export const SAVINGS_OPERATIONS_VERSION = "savings-operations-1.0.0";

export const OPERATION_KINDS = [
  "buy",
  "sell",
  "dividend",
  "interest",
  "amortization",
  "stock_dividend",
  "deposit",
  "withdrawal",
  "conversion",
  "repo",
  "overdraft",
  "unknown",
] as const;
export type OperationKind = (typeof OPERATION_KINDS)[number];

const { parseDecimal, formatDecimal, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "savings-operations";
const parse = (value: string) => parseDecimal(value, PATH);

export type SavingsOperation = {
  readonly key: string;
  readonly on: string;
  readonly settledOn: string;
  readonly kind: OperationKind;
  readonly ticker: string | null;
  /** Con signo; `null` cuando la fila no mueve títulos. */
  readonly quantity: string | null;
  readonly price: string | null;
  readonly currency: MovementCurrency;
  readonly amount: string;
  /** Gastos e impuestos aparte, en pesos y positivos. */
  readonly costsArs: string;
  /** Sólo si no se reconoció. */
  readonly text: string | null;
};

const folded = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function kindOf(row: SavingsMovement): OperationKind {
  const text = folded(row.text);
  const [head = "", , side = ""] = text.split("/").map((part) => part.trim());
  if (head === "boleto") {
    if (side === "compra") return "buy";
    if (side === "venta") return "sell";
    return /^apcol(?:con|fut)$/u.test(side) ? "repo" : "unknown";
  }
  if (head === "dividendo en efectivo") return "dividend";
  if (head === "dividendo en acciones") return "stock_dividend";
  if (head === "renta") return "interest";
  if (head === "amortizacion") return "amortization";
  if (head === "recibo de cobro" && row.ticker === null) return "deposit";
  if (head === "comprobante de pago" && row.ticker === null)
    return "withdrawal";
  if (head.startsWith("cargo por descubierto")) return "overdraft";
  if (
    head === "movimiento manual" &&
    /^movimiento manual \/ (?:conversion\b|renta cv\b.* a cable$)/u.test(text)
  )
    return "conversion";
  return "unknown";
}

const TRADES: ReadonlySet<OperationKind> = new Set(["buy", "sell"]);
/** Los que traen sus gastos en otra fila. */
const WITH_COSTS: ReadonlySet<OperationKind> = new Set([
  "buy",
  "sell",
  "dividend",
  "interest",
  "amortization",
]);
const MOVES_UNITS: ReadonlySet<OperationKind> = new Set([
  "buy",
  "sell",
  "stock_dividend",
]);

/** Las filas de un mismo hecho: el boleto de una operación, o el cobro de un día. */
function groupKey(row: SavingsMovement, kind: OperationKind): string | null {
  if (!WITH_COSTS.has(kind)) return null;
  const ticket = TRADES.has(kind) ? row.text.split("/")[1]?.trim() : "";
  return [kind, row.tradedOn, row.ticker, ticket].join("|");
}

/** La última primero. */
export function savingsOperations(
  rows: readonly SavingsMovement[],
): SavingsOperation[] {
  const groups = new Map<
    string,
    { kind: OperationKind; rows: SavingsMovement[] }
  >();
  for (const [index, row] of rows.entries()) {
    const kind = kindOf(row);
    const key = groupKey(row, kind) ?? `fila|${String(index)}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { kind, rows: [row] });
    else group.rows.push(row);
  }
  const operations: Omit<SavingsOperation, "key">[] = [];
  for (const { kind, rows: group } of groups.values()) {
    const isCost = (row: SavingsMovement) =>
      WITH_COSTS.has(kind) &&
      row.currency === "ARS" &&
      row.price === "-1" &&
      parse(row.amount).lessThan(ZERO);
    const costs = group.filter(isCost);
    const main = group.filter((row) => !isCost(row));
    // Los gastos solos no son una operación: quedan a la vista, sin clasificar.
    const shown = main.length === 0 ? costs : main;
    for (const [index, row] of shown.entries()) {
      const units = MOVES_UNITS.has(kind) && main.length > 0;
      operations.push({
        on: row.tradedOn,
        settledOn: row.settledOn,
        kind: main.length === 0 ? "unknown" : kind,
        ticker: row.ticker,
        quantity: units ? row.quantity : null,
        price: units && TRADES.has(kind) ? row.price : null,
        currency: row.currency,
        amount: row.amount,
        costsArs:
          index === 0 && main.length > 0
            ? formatDecimal(
                costs
                  .reduce((total, cost) => total.plus(parse(cost.amount)), ZERO)
                  .negated(),
                PATH,
              )
            : "0",
        text: kind === "unknown" || main.length === 0 ? row.text : null,
      });
    }
  }
  return operations
    .map((operation, index) => ({ key: String(index), ...operation }))
    .sort((a, b) => b.on.localeCompare(a.on));
}

export const COLLECTED_KINDS = [
  "dividend",
  "interest",
  "amortization",
] as const;
type CollectedKind = (typeof COLLECTED_KINDS)[number];
type Collected = Readonly<Record<CollectedKind, string>> & {
  /** Lo cobrado en pesos menos los gastos, que Balanz siempre descuenta en pesos. */
  readonly pesos: string;
};
export type CollectedMonth = Collected & {
  /** `2026-12`. */
  readonly key: string;
};
export type SavingsCollected = {
  readonly months: readonly CollectedMonth[];
  readonly total: Collected;
};
export const COLLECTED_MONTHS = 12;

/**
 * Lo cobrado en los últimos doce meses, el más nuevo primero. Los dólares y los pesos
 * no se mezclan: cada uno queda en lo que Balanz acreditó, sin elegir una cotización.
 */
export function collectedSavings(
  operations: readonly SavingsOperation[],
  today: string,
): SavingsCollected {
  const empty = () => ({
    dividend: ZERO as Dec,
    interest: ZERO as Dec,
    amortization: ZERO as Dec,
    pesos: ZERO as Dec,
  });
  const months = new Map<string, ReturnType<typeof empty>>();
  for (
    let day = today;
    months.size < COLLECTED_MONTHS;
    day = subtractDays(`${day.slice(0, 7)}-01`, 1)
  )
    months.set(day.slice(0, 7), empty());
  const total = empty();
  for (const { kind, on, currency, amount, costsArs } of operations) {
    const month = months.get(on.slice(0, 7));
    if (month === undefined) continue;
    if (kind !== "dividend" && kind !== "interest" && kind !== "amortization")
      continue;
    for (const target of [month, total]) {
      const field = currency === "ARS" ? "pesos" : kind;
      target[field] = target[field].plus(parse(amount));
      target.pesos = target.pesos.minus(parse(costsArs));
    }
  }
  const show = (row: ReturnType<typeof empty>): Collected => ({
    dividend: toFixedScale(row.dividend, 2, PATH),
    interest: toFixedScale(row.interest, 2, PATH),
    amortization: toFixedScale(row.amortization, 2, PATH),
    pesos: toFixedScale(row.pesos, 2, PATH),
  });
  return {
    months: [...months].map(([key, row]) => ({ key, ...show(row) })),
    total: show(total),
  };
}

export type SavingsCoverage = {
  readonly from: string;
  readonly to: string;
  readonly readAt: string;
};
export type UnitsCheck =
  /** Falta historia, o la cartera es más nueva que los movimientos. */
  | { readonly status: "pending" }
  | { readonly status: "matches" }
  | { readonly status: "differs"; readonly tickers: readonly string[] };

/**
 * ¿Lo comprado menos lo vendido da lo que se tiene? (ADR 0094, Decisión 2). No corrige
 * ninguna de las dos lecturas: nombra las especies que no cierran.
 */
export function checkUnits(input: {
  readonly operations: readonly SavingsOperation[];
  readonly coverage: SavingsCoverage | null;
  /** El primer día con plata en la cuenta. */
  readonly openedOn: string | null;
  readonly reading: SavingsPortfolioReading | null;
}): UnitsCheck {
  const { operations, coverage, openedOn, reading } = input;
  if (
    coverage === null ||
    openedOn === null ||
    reading === null ||
    coverage.from > openedOn ||
    Date.parse(coverage.readAt) < Date.parse(reading.capturedAt)
  )
    return { status: "pending" };
  const units = new Map<string, Dec>();
  const add = (ticker: string, value: Dec) =>
    units.set(ticker, (units.get(ticker) ?? ZERO).plus(value));
  for (const { ticker, quantity } of operations)
    if (ticker !== null && quantity !== null) add(ticker, parse(quantity));
  for (const { ticker, quantity } of reading.positions)
    add(ticker, parse(quantity).negated());
  const tickers = [...units]
    .filter(([, left]) => !left.isZero())
    .map(([ticker]) => ticker)
    .sort();
  return tickers.length === 0
    ? { status: "matches" }
    : { status: "differs", tickers };
}
