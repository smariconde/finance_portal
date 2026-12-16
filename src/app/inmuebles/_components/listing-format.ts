import type { ListingCurrency } from "@/modules/real-estate/domain/listing-capture";
import type { LocationReading } from "@/modules/real-estate/domain/listing-location";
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

/** Los barrios que tienen avisos ubicados, por su clave. */
export function barrioNames(
  locations: ReadonlyMap<string, LocationReading>,
): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  for (const { barrio } of locations.values())
    if (barrio !== null) names.set(barrio.barrioKey, barrioLabel(barrio.name));
  return names;
}

/** Los mismos barrios como opciones, por nombre. */
/** Los barrios que publica una corrida de evaluación (`F15-03`), con su nombre legible. */
export function labelledBarrios(
  barrios: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  return new Map([...barrios].map(([key, name]) => [key, barrioLabel(name)]));
}

export function barrioOptions(
  names: ReadonlyMap<string, string>,
): readonly { readonly key: string; readonly name: string }[] {
  return [...names]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}
