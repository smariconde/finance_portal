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
