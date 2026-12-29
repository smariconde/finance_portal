import {
  createDecimalOperations,
  HUNDRED,
  sum,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";
import type { IolBalances } from "@/modules/wealth/domain/iol-account";
import type { IolInstrumentSheet } from "@/modules/wealth/domain/iol-instrument-sheet";
import { assetClassOf } from "@/modules/wealth/domain/wealth-instrument";
import {
  buildWealthPortfolio,
  type AccountCheck,
  type ValuedPosition,
  type WealthPortfolio,
} from "@/modules/wealth/domain/wealth-portfolio";

import type {
  SavingsCurrency,
  SavingsPortfolioReading,
  SavingsPosition,
} from "./savings-reading";

/**
 * Los ahorros personales como cartera (`savings-portfolio-1.0.0`, ADR 0094). Usa el
 * mismo cálculo que Patrimonio con otros datos: ningún total de uno entra en el otro.
 *
 * Se suma en pesos y se pasa a dólares con el MEP de Balanz. El dólar cable entra por
 * lo que vale en pesos, así que en dólares MEP es más que su nominal; el total en
 * dólares de Balanz lo cuenta uno a uno y por eso no se usa.
 */
export const SAVINGS_PORTFOLIO_VERSION = "savings-portfolio-1.0.0";
export const SAVINGS_BROKER = "Balanz";

const { parseDecimal, divide, formatDecimal, toFixedScale } =
  createDecimalOperations((code, message) => new Error(`${code}: ${message}`));
const PATH = "savings-portfolio";
const parse = (value: string) => parseDecimal(value, PATH);

export type SavingsPortfolio = {
  readonly on: string;
  readonly capturedAt: string;
  readonly portfolio: WealthPortfolio;
  /** Cada saldo en su moneda; los que están en cero también, porque se leyeron. */
  readonly cash: readonly {
    readonly currency: SavingsCurrency;
    readonly amount: string;
  }[];
  /**
   * Cuánto cambió desde el cierre anterior, según Balanz. `null` el día que entró o
   * salió plata: cómo la cuenta Balanz no está medido.
   */
  readonly dayChange: {
    readonly amountArs: string;
    readonly percent: string;
  } | null;
  /** El total de Torii contra el que muestra Balanz. */
  readonly check: AccountCheck;
};

/** Balanz ya junta las especies de una emisión: la letra final nunca se saca. */
function positionOf(row: SavingsPosition): ValuedPosition {
  const position: ValuedPosition = {
    symbol: row.ticker,
    name: row.name,
    type: row.type,
    assetClass: "",
    currency: "ARS",
    lotSize: "1",
    quantity: row.quantity,
    price: row.price,
    totalCost: row.costArs,
    unrealizedPl: row.unrealizedArs,
    parentSymbol: null,
    maturityDate: null,
    valueArs: row.valueArs,
  };
  // Un fondo o una caución pagan en su moneda; en lo demás la dice el instrumento.
  const paysInItsCurrency = ["fund", "repo"].includes(assetClassOf(position));
  return paysInItsCurrency && !/^pesos?$/iu.test(row.currency)
    ? { ...position, currency: /d[oó]lar/iu.test(row.currency) ? "USD" : "" }
    : position;
}

export const savingsPositions = (
  reading: SavingsPortfolioReading,
): ValuedPosition[] => reading.positions.map(positionOf);

function balancesOf(reading: SavingsPortfolioReading, mep: Dec): IolBalances {
  const none = { t0: "0", t1: "0", t2: "0", t3: "0" };
  const balance = (value: Dec) => {
    const terms = { ...none, t0: formatDecimal(value, PATH) };
    return { totals: terms, available: terms, committed: none };
  };
  const inArs = (rows: SavingsPortfolioReading["cash"]) =>
    sum(rows.map((row) => parse(row.amount).times(parse(row.rateArs))));
  return {
    ars: balance(inArs(reading.cash.filter((row) => row.currency === "ARS"))),
    usd: balance(
      divide(
        inArs(reading.cash.filter((row) => row.currency !== "ARS")),
        mep,
        PATH,
      ),
    ),
  };
}

export function buildSavingsPortfolio(input: {
  readonly reading: SavingsPortfolioReading;
  /** Las fichas de renta fija que Torii ya guarda; sin una, su corte no se sabe. */
  readonly sheets: ReadonlyMap<string, IolInstrumentSheet>;
  readonly companySectors?: ReadonlyMap<string, string>;
}): SavingsPortfolio {
  const { reading } = input;
  const mep = parse(reading.mep);
  const values = reading.positions.map((row) => parse(row.valueArs));
  const portfolio = buildWealthPortfolio({
    accounts: [
      {
        holderId: "balanz",
        name: SAVINGS_BROKER,
        snapshot: {
          on: reading.on,
          capturedAt: reading.capturedAt,
          balances: balancesOf(reading, mep),
          positions: savingsPositions(reading),
          reportedPositionsArs: formatDecimal(sum(values), PATH),
          performance: null,
        },
      },
    ],
    sheets: input.sheets,
    rate: { value: reading.mep, on: reading.on },
    companySectors: input.companySectors,
  });

  const cashArs = sum(
    reading.cash.map((row) => parse(row.amount).times(parse(row.rateArs))),
  );
  const gap = sum(values).plus(cashArs).minus(parse(reading.totalArs));
  // Balanz redondea al peso cada tenencia y también el total.
  const tolerance = parse("0.5").times(reading.positions.length + 1);
  const previous = parse(reading.previousTotalArs);
  const change = parse(reading.totalArs).minus(previous);

  return {
    on: reading.on,
    capturedAt: reading.capturedAt,
    portfolio,
    cash: reading.cash.map(({ currency, amount }) => ({ currency, amount })),
    dayChange:
      previous.greaterThan(ZERO) && parse(reading.movementsArs).isZero()
        ? {
            amountArs: toFixedScale(change, 0, PATH),
            percent: toFixedScale(
              divide(change, previous, PATH).times(HUNDRED),
              2,
              PATH,
            ),
          }
        : null,
    check: {
      status: gap.abs().lessThanOrEqualTo(tolerance) ? "matches" : "differs",
      differenceArs: toFixedScale(gap, 2, PATH),
    },
  };
}

/** `savings-freshness-1.0.0`: a los siete días sin entrar a Balanz, se avisa. */
export const SAVINGS_STALE_DAYS = 7;
export function savingsAge(
  on: string,
  today: string,
): { readonly days: number; readonly stale: boolean } {
  const days = Math.max(0, calendarDaysBetween(on, today));
  return { days, stale: days > SAVINGS_STALE_DAYS };
}
