import {
  createDecimalOperations,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";

import { interimMonths, type CnvStatement } from "./cnv-statements";

/**
 * Cuánto debe un emisor y con qué lo paga (`issuer-credit-1.0.0`, `F16-06`). Son
 * relaciones, no un puntaje: Torii no califica a nadie.
 *
 * Cada relación sale de **un** balance. Los pesos de cada presentación tienen otro
 * poder de compra, así que nunca se suman trimestres de dos. Un trimestre se lleva a
 * un año multiplicando, y se dice.
 */
export const ISSUER_CREDIT_VERSION = "issuer-credit-1.0.0";

const { parseDecimal, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "issuer-credit";
const parse = (value: string) => parseDecimal(value, PATH);
const ratio = (value: Dec) => toFixedScale(value, 2, PATH);

export type CreditGap =
  /** La cuenta está vacía, o el EBITDA se contradice. */
  | "not_reported"
  /** Resultado negativo: la relación no significa nada. */
  | "negative_result"
  /** No debe, o no pagó intereses. */
  | "no_debt"
  | "no_costs"
  /** No se sabe cuántos meses cubre. */
  | "period_unknown";

export type Ratio =
  | { readonly value: string; readonly gap: null }
  | { readonly value: null; readonly gap: CreditGap };

const gap = (code: CreditGap): Ratio => ({ value: null, gap: code });
const some = (value: Dec): Ratio => ({ value: ratio(value), gap: null });

export type CreditPoint = {
  readonly closedOn: string;
  readonly filingId: string;
  /** Meses de resultados; 12 en un ejercicio y `null` si no se puede saber. */
  readonly months: 3 | 6 | 9 | 12 | null;
  /** Deuda financiera menos caja, en pesos de ese balance. */
  readonly netDebtArs: string | null;
  /** Deuda neta / EBITDA de un año. Negativo: tiene más caja que deuda. */
  readonly leverage: Ratio;
  /** Resultado operativo / costos financieros del mismo período. */
  readonly coverage: Ratio;
  /** Qué parte de la deuda vence en un año, en %. */
  readonly dueWithinYear: Ratio;
  /** Caja / deuda que vence en un año. */
  readonly cashOverDue: Ratio;
};

export function creditPoint(
  statement: CnvStatement,
  yearEnd: string | null,
): CreditPoint {
  const months = statement.annual
    ? 12
    : yearEnd === null
      ? null
      : interimMonths(yearEnd, statement.closedOn);
  const read = (value: string | null) => (value === null ? null : parse(value));
  const short = read(statement.debtShort);
  const long = read(statement.debtLong);
  const cash = read(statement.cash);
  const debt = short === null || long === null ? null : short.plus(long);
  const net = debt === null || cash === null ? null : debt.minus(cash);
  const ebitda = read(statement.ebitda);
  const operating = read(statement.operatingResult);
  const costs = read(statement.financialCosts);

  const leverage = (): Ratio => {
    if (debt !== null && debt.isZero()) return gap("no_debt");
    if (net === null || ebitda === null) return gap("not_reported");
    if (!ebitda.gt(0)) return gap("negative_result");
    if (months === null) return gap("period_unknown");
    return some(net.div(ebitda.times(12).div(months)));
  };
  const coverage = (): Ratio => {
    if (operating === null || costs === null) return gap("not_reported");
    if (costs.isZero()) return gap("no_costs");
    return some(operating.div(costs));
  };
  return {
    closedOn: statement.closedOn,
    filingId: statement.id,
    months,
    netDebtArs:
      net === null || statement.unit === null
        ? null
        : toFixedScale(net.times(statement.unit), 0, PATH),
    leverage: leverage(),
    coverage: coverage(),
    dueWithinYear:
      debt === null
        ? gap("not_reported")
        : debt.isZero()
          ? gap("no_debt")
          : some(short!.div(debt).times(100)),
    cashOverDue:
      short === null || cash === null
        ? gap("not_reported")
        : short.isZero()
          ? gap("no_debt")
          : some(cash.div(short)),
  };
}

/** Del más nuevo al más viejo; el trimestre, si hay, va primero. */
export function creditHistory(
  statements: readonly CnvStatement[],
): CreditPoint[] {
  const rows = [...statements].sort((a, b) =>
    b.closedOn.localeCompare(a.closedOn),
  );
  return rows.map((row) =>
    creditPoint(
      row,
      rows.find((other) => other.annual && other.closedOn < row.closedOn)
        ?.closedOn ?? null,
    ),
  );
}
