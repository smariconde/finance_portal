import { formatAmount } from "@/modules/valuation/domain/display-format";
import type {
  OperationKind,
  SavingsOperation,
} from "@/modules/savings/domain/savings-operations";

export const KIND_LABEL: Record<OperationKind, string> = {
  buy: "Compra",
  sell: "Venta",
  dividend: "Dividendo",
  interest: "Renta",
  amortization: "Capital",
  stock_dividend: "Dividendo en acciones",
  deposit: "Aporte",
  withdrawal: "Retiro",
  conversion: "Cambio de dólar",
  repo: "Caución",
  overdraft: "Descubierto",
  unknown: "Sin clasificar",
};

export const FILTERS = [
  { value: "all", label: "Todos" },
  { value: "trades", label: "Operaciones" },
  { value: "collected", label: "Cobros" },
  { value: "cash", label: "Aportes" },
] as const;
export type OperationFilter = (typeof FILTERS)[number]["value"];

const KINDS: Record<
  Exclude<OperationFilter, "all">,
  ReadonlySet<OperationKind>
> = {
  trades: new Set(["buy", "sell"]),
  collected: new Set([
    "dividend",
    "interest",
    "amortization",
    "stock_dividend",
  ]),
  cash: new Set(["deposit", "withdrawal"]),
};
export const passes = (
  { kind }: SavingsOperation,
  filter: OperationFilter,
): boolean => filter === "all" || KINDS[filter].has(kind);

/** `+US$ 12,50`, `−$ 1.200`. */
export function signedAmount({
  currency,
  amount,
}: Pick<SavingsOperation, "currency" | "amount">): string {
  const pesos = currency === "ARS";
  const sign = amount.startsWith("-") ? "−" : "+";
  const size = formatAmount(amount.replace("-", ""), { scale: pesos ? 0 : 2 });
  return `${sign}${pesos ? "$" : "US$"} ${size}${currency === "USD_CABLE" ? " cable" : ""}`;
}

const units = (value: string) =>
  formatAmount(value.replace("-", ""), { scale: value.includes(".") ? 4 : 0 });

/** `10 a US$ 150,25`; `null` si no movió títulos. */
export function unitsText(row: SavingsOperation): string | null {
  if (row.quantity === null) return null;
  if (row.price === null) return units(row.quantity);
  const sign = row.currency === "ARS" ? "$" : "US$";
  return `${units(row.quantity)} a ${sign} ${formatAmount(row.price, { scale: 2 })}`;
}

export const costsText = ({ costsArs }: SavingsOperation): string | null =>
  Number(costsArs) === 0
    ? null
    : `$ ${formatAmount(costsArs, { scale: 0 })} de gastos`;
