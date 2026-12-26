import { monthTitle } from "@/app/_components/market-format";
import { formatAmount } from "@/modules/valuation/domain/display-format";
import type { BondPaymentsGap } from "@/modules/wealth/domain/bond-payments";
import type { CashReuse } from "@/modules/wealth/domain/cash-reuse";
import type {
  CollectionKind,
  FlowPayment,
  PaymentState,
} from "@/modules/wealth/domain/fixed-income-flows";

import { GAP_LABEL } from "../catalogo/_components/catalog-labels";

export const usd = (value: string) =>
  `US$\u00a0${formatAmount(value, { scale: 0 })}`;
export function money(currency: string, value: string): string {
  if (currency === "USD")
    return `US$\u00a0${formatAmount(value, { scale: 2 })}`;
  if (currency === "ARS") return `$\u00a0${formatAmount(value, { scale: 0 })}`;
  return `${formatAmount(value, { scale: 2 })} (${currency})`;
}

export const PAYS_LABEL: Record<FlowPayment["pays"], string> = {
  interest: "Renta",
  amortization: "Capital",
  both: "Renta y capital",
};
export const KIND_LABEL: Record<CollectionKind, string> = {
  interest: "Renta",
  amortization: "Capital",
  dividend: "Dividendo",
};
export const STATE_LABEL: Record<PaymentState, string> = {
  expected: "Esperado",
  collected: "Cobrado",
  partial: "Cobrado de menos",
  late: "Demorado",
  unverified: "Sin confirmar",
};

export const NO_INDEX = GAP_LABEL.index_missing;
export const PAYMENT_GAP_LABEL: Record<BondPaymentsGap, string> = {
  ...GAP_LABEL,
  no_sheet: "falta leer su ficha en IOL",
  unsupported: "su tasa o su moneda no se puede calcular",
};

const ORDINAL = ["1.er", "2.º", "3.er", "4.º"] as const;
/** `2027-T1` → `1.er trimestre 2027`. */
export const quarterLabel = (key: string) =>
  `${ORDINAL[Number(key.slice(6)) - 1]} trimestre ${key.slice(0, 4)}`;
export const quarterTick = (key: string) =>
  `${key.slice(5)} ${key.slice(2, 4)}`;
export const monthLabel = (key: string) => monthTitle(key);

/** Qué pasó con lo que se cobró. */
export function reuseText(reuse: CashReuse, currency: string): string {
  const has = (key: keyof CashReuse) => Number(reuse[key]) > 0;
  const parts = [
    has("idle") ? "sigue en la cuenta" : null,
    has("invested") ? "reinvertido" : null,
    has("withdrawn") ? "retirado" : null,
    has("unexplained") ? "salió de la cuenta" : null,
  ].filter((part) => part !== null);
  const text =
    parts.length === 1
      ? parts[0]!
      : has("idle")
        ? `quedan ${money(currency, reuse.idle)} en la cuenta`
        : parts.join(" y ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
