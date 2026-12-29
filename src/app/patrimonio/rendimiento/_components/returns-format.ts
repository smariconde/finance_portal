import { shortMonthYear } from "@/app/_components/market-format";
import {
  formatAmount,
  formatCompactAmount,
  formatSignedAmount,
} from "@/modules/valuation/domain/display-format";
import type {
  ReferenceGap,
  ReferenceKey,
  ReturnCurrency,
  ReturnPoint,
  ReturnsGap,
  TwrGap,
  XirrGap,
} from "@/modules/wealth/domain/wealth-returns";

const SIGN: Record<ReturnCurrency, string> = { USD: "US$", ARS: "$" };

export const money = (currency: ReturnCurrency, value: string) =>
  `${SIGN[currency]}\u00a0${formatAmount(value, { scale: 0 })}`;
/** En el eje, sin decimales de más y sin partir el renglón. */
export const axisAmount = (value: number) =>
  Math.abs(value) < 1_000_000
    ? formatAmount(value.toFixed(2), { scale: 0 })
    : formatCompactAmount(value.toFixed(0), { scale: 1 })
        .replace(/,0(?=\s|$)/u, "")
        .replace(/\s/gu, "\u00a0");
/** `+US$ 120`, `−US$ 80`. */
export function signedMoney(currency: ReturnCurrency, value: string): string {
  const text = formatSignedAmount(value, { scale: 0 });
  const sign = /^[+\-−]/u.exec(text)?.[0] ?? "";
  return `${sign}${SIGN[currency]}\u00a0${text.slice(sign.length)}`;
}
/** Hasta acá se marcan días; más largo, comienzos de mes. */
const DAY_TICKS_UNTIL = 100;
const DAY_TICKS = 8;
const MONTH_TICKS = 12;
/** Los días que se marcan en el eje, de días seguidos. */
export function dateTicks(days: readonly string[]): {
  readonly ticks: readonly string[];
  readonly format: (day: string) => string;
} {
  if (days.length <= DAY_TICKS_UNTIL) {
    const step = Math.ceil(days.length / (DAY_TICKS * 7)) * 7;
    return {
      ticks: days.filter((_, index) => index % step === 0),
      format: (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`,
    };
  }
  const months = days.filter((day) => day.endsWith("-01"));
  const step =
    [1, 2, 3, 6, 12, 24].find((size) => months.length / size <= MONTH_TICKS) ??
    60;
  return {
    // Contados desde enero, así un paso de tres marca trimestres.
    ticks: months.filter((day) => {
      const [year, month] = day.split("-").map(Number) as [number, number];
      return (year * 12 + month - 1) % step === 0;
    }),
    format: shortMonthYear,
  };
}

/** Lo que va a la tabla: cada semana en un período corto, y si no cada mes. */
export function tablePoints(points: readonly ReturnPoint[]) {
  const weekly = points.length <= DAY_TICKS_UNTIL;
  return points.filter(({ on }, index) => {
    const next = points[index + 1];
    if (next === undefined) return true;
    return weekly
      ? new Date(`${on}T00:00:00Z`).getUTCDay() === 5
      : next.on.slice(0, 7) !== on.slice(0, 7);
  });
}

/** Los dos importes ya vienen en centavos. */
export const gainOf = ({ value, contributed }: ReturnPoint) =>
  (
    (Math.round(Number(value) * 100) - Math.round(Number(contributed) * 100)) /
    100
  ).toFixed(2);

export const RETURNS_GAP: Record<ReturnsGap, string> = {
  no_history:
    "Todavía no se leyó la historia de una cuenta. Se lee sola al abrir Cartera.",
  too_short: "Hace falta más de un día de historia en común.",
  missing_day: "A la historia de IOL le falta un día en el medio.",
  mep_missing: "Falta el dólar MEP de un día con ingresos o retiros.",
  no_money: "En lo que se leyó, las cuentas nunca tuvieron plata.",
};
export const RATE_GAP: Record<TwrGap | XirrGap, string> = {
  value_without_deposit:
    "Apareció valor en la cuenta sin un ingreso informado.",
  no_root: "Ninguna tasa explica esos movimientos.",
  multiple_roots: "Hay más de una tasa posible: no se elige una.",
};
export const REFERENCE_LABEL: Record<ReferenceKey, string> = {
  cash_usd: "Dólares sin invertir",
  sp500: "S&P 500 con dividendos",
  inflation: "Lo que subieron los precios",
};
export const REFERENCE_GAP: Record<ReferenceGap, string> = {
  no_level: "Falta su valor en alguna de esas fechas",
  overdrawn: "Con esos retiros se quedaba sin plata",
};
