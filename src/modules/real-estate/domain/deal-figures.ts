import type { DealLedger, LedgerScenario } from "./deal-ledger";

/**
 * Lo que un negocio pide y deja (`F15-18`): capital, plazo y ganancia si vende;
 * capital y renta neta si se alquila. Sale del desglose (`deal-ledger-1.0.0`),
 * así que no hay otra fórmula, y se lee en el escenario **estricto**, el mismo
 * que decide el veredicto y el precio hasta el que cierra. No incluye los gastos
 * de tenencia (owner, 2026-12-21): dependen de cada casa.
 */
export type DealFigures =
  | {
      /** La compra con sus gastos más toda la obra. */
      readonly investedUsd: number;
      readonly months: number;
      /** Negativa si se pierde. */
      readonly profitUsd: number;
    }
  | {
      readonly investedUsd: number;
      readonly netYearUsd: number;
    };

function figuresAt(
  { investedUsd, sale, rent }: LedgerScenario,
  months: number | null,
): DealFigures | null {
  if (sale !== null && months !== null)
    return { investedUsd, months, profitUsd: sale.profitUsd };
  if (rent !== null) return { investedUsd, netYearUsd: rent.netYearUsd };
  return null;
}

/** Las cifras de un negocio en el escenario que decide. */
export function dealFigures(ledger: DealLedger): DealFigures | null {
  return figuresAt(ledger.strict, ledger.factors.months);
}

/** Las mismas con la obra al costo, sin su colchón. */
export function baseFigures(ledger: DealLedger): DealFigures | null {
  return figuresAt(ledger.base, ledger.factors.months);
}

/**
 * Lo que rinde lo invertido: la ganancia de todo el plazo, o la renta neta de un
 * año. `null` sin capital.
 */
export function returnOnInvested(figures: DealFigures): number | null {
  if (!(figures.investedUsd > 0)) return null;
  return (
    ("profitUsd" in figures ? figures.profitUsd : figures.netYearUsd) /
    figures.investedUsd
  );
}

/** El retorno de un plazo llevado a doce meses; `null` si se pierde todo. */
export function annualReturn(value: number, months: number): number | null {
  return value > -1 && months > 0 ? (1 + value) ** (12 / months) - 1 : null;
}
