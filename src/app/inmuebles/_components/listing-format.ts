import type { ListingCurrency } from "@/modules/real-estate/domain/listing-capture";
import { formatAmount } from "@/modules/valuation/domain/display-format";

/** Decimales que trae el valor, hasta dos: un precio redondo no muestra «,00». */
function scaleOf(value: string): number {
  return value.includes(".") ? Math.min(value.split(".")[1]!.length, 2) : 0;
}

export function formatListingPrice(
  amount: string | null,
  currency: ListingCurrency | null,
): string {
  if (amount === null || currency === null) return "Consultar";
  return `${currency} ${formatAmount(amount, { scale: scaleOf(amount) })}`;
}

/** El catálogo municipal viene en mayúsculas: «GENERAL PAZ» → «General Paz». */
export function barrioLabel(name: string): string {
  return name
    .toLocaleLowerCase("es-AR")
    .split(" ")
    .map((word, index) =>
      /^[ivx]+$/u.test(word)
        ? word.toUpperCase()
        : index > 0 && /^(de|del|la|las|los|el|y)$/u.test(word)
          ? word
          : word.charAt(0).toLocaleUpperCase("es-AR") + word.slice(1),
    )
    .join(" ");
}

export function formatArea(value: string | null): string | null {
  return value === null
    ? null
    : `${formatAmount(value, { scale: scaleOf(value) })} m²`;
}
