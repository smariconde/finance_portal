import { axisAmount } from "@/app/patrimonio/rendimiento/_components/returns-format";
import {
  formatAmount,
  formatCalendarDate,
} from "@/modules/valuation/domain/display-format";
import { IOL_FEES } from "@/modules/wealth/domain/fixed-income-catalog";
import type { ProjectionReferences } from "@/modules/wealth/domain/projection-references";
import type { ProjectionCase } from "@/modules/wealth/domain/wealth-projection";

export { axisAmount };

export const CASE_LABEL: Record<ProjectionCase, string> = {
  low: "Si va mal",
  mid: "En el medio",
  high: "Si va bien",
};

/** Sin centavos: es una estimación. Un cero negativo se escribe como cero. */
const digits = (value: number) =>
  formatAmount(String(Math.abs(Math.round(value))), { scale: 0 });
const minus = (value: number) => (Math.round(value) < 0 ? "−" : "");
const plus = (value: number) => (Math.round(value) > 0 ? "+" : "");
export const usd = (value: number) =>
  `${minus(value)}US$\u00a0${digits(value)}`;
/** Para una tabla que ya dice que son dólares. */
export const amount = (value: number) => `${minus(value)}${digits(value)}`;
export const signedAmount = (value: number) => `${plus(value)}${amount(value)}`;
export const percent = (value: number, scale = 1) =>
  `${formatAmount(value.toFixed(scale), { scale })}\u00a0%`;
export const yearsText = (years: number | string) =>
  Number(years) === 1 ? "1 año" : `${years} años`;

export const PROBLEM_TEXT: Record<string, string> = {
  not_a_percent: "Hay un porcentaje que no se entiende o es demasiado grande.",
  not_an_amount: "Hay un monto que no se entiende.",
  not_years: "Los años van de 1 a 40.",
  not_ordered: "Cada caso tiene que rendir igual o más que el anterior.",
  not_a_range: "Los tres casos son iguales: hace falta un rango.",
};

/** Lo que se sabe de cada supuesto, para leer al lado; vacío si falta el dato. */
export function referenceTexts(references: ProjectionReferences) {
  const { sp500, expectedEquity, heldBonds, dollarNotes, dollarFunds } =
    references;
  const join = (...parts: readonly (string | false)[]) =>
    parts.filter((part) => part !== false).join(" ");
  return {
    equity: join(
      sp500 !== null &&
        `El S&P 500 con dividendos rindió ${percent(sp500.percent)} por año desde el ${formatCalendarDate(sp500.from)}.`,
      expectedEquity !== null &&
        `Damodaran espera ${percent(expectedEquity.percent)} (${expectedEquity.year}).`,
    ),
    bonds: join(
      heldBonds !== null &&
        `Lo que tienen en dólares rinde ${percent(heldBonds)}.`,
      dollarNotes !== null &&
        `La ON del medio del catálogo, ${percent(dollarNotes)}.`,
    ),
    liquidity:
      dollarFunds === null
        ? ""
        : dollarFunds.min === dollarFunds.max
          ? `El fondo de liquidez en dólares rinde ${percent(dollarFunds.max)}.`
          : `Los fondos de liquidez en dólares rinden de ${percent(dollarFunds.min)} a ${percent(dollarFunds.max)}.`,
    dividendPercent: "",
    inflationPercent: "La meta de la Reserva Federal es 2\u00a0%.",
    purchaseCostPercent: `IOL cobra ${percent(IOL_FEES.bond, 2)} en ON y bonos.`,
    yearlyCostPercent: "Lo que cobran por año el ETF o el fondo.",
  } as const;
}
