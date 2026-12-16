import {
  Building2,
  Car,
  Hammer,
  House,
  HousePlus,
  KeyRound,
  type LucideIcon,
} from "lucide-react";

import type {
  BestUseDiscardReason,
  IndexBestUse,
  IndexStress,
} from "@/modules/real-estate/domain/best-use";
import type { DealKind } from "@/modules/real-estate/domain/deal-kinds";

const oneDecimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** El ícono de cada negocio; el nombre va siempre al lado. */
export const DEAL_KIND_ICONS: Readonly<Record<DealKind, LucideIcon>> = {
  livein: House,
  flip: Hammer,
  rent: KeyRound,
  develop: Building2,
  expand: HousePlus,
  parking: Car,
};

/** El motivo de un negocio descartado, en pocas palabras. */
const REASON_LABELS: Readonly<Record<BestUseDiscardReason, string>> = {
  no_price: "Sin precio",
  no_covered_area: "Sin superficie cubierta",
  fx_unavailable: "Sin tipo de cambio",
  finished_band_unavailable: "Sin banda de su tipo",
  new_band_unavailable: "Sin banda de deptos",
  no_apartment_market: "Sin deptos en la zona",
  horizontal_property_unit: "Unidad en PH",
  no_own_lot: "Sin lote propio",
  no_location: "Sin ubicación",
  lot_too_large: "Lote de loteo",
  land_area_missing: "Sin superficie de terreno",
  zoning_unknown: "Zona desconocida",
  fos_not_published: "Zona sin FOS",
  fot_and_height_not_published: "Zona sin FOT ni altura",
  housing_not_admitted: "Zona sin vivienda",
  no_yard_surplus: "Sin lugar en el patio",
  units_leave_nothing: "Ampliar no deja",
  no_parking_market: "Sin cocheras en la zona",
  no_rent_market: "Sin alquileres parecidos en la zona",
  lot_too_small: "Lote chico para playa",
  not_applicable: "No aplica",
  case_unavailable: "Sin caso",
};

export function gapLabel(reason: BestUseDiscardReason): string {
  return REASON_LABELS[reason];
}

/** Por qué no hay negocio: el primer motivo que dice algo del inmueble. */
export function noBusinessText(
  use: Pick<IndexBestUse, "discarded"> | null,
): string {
  const discarded = use?.discarded ?? [];
  const reason =
    discarded.find((item) => item.reason !== "not_applicable") ?? discarded[0];
  return reason === undefined ? "Sin caso" : REASON_LABELS[reason.reason];
}

/** Lo que deja alquilada por año, ya sin gastos ni meses vacíos. */
export const yieldText = (fraction: number): string =>
  `${oneDecimal.format(fraction * 100)} %`;

/**
 * El margen en palabras: lo que sobra o lo que hay que bajar. Desde −100 % el
 * máximo es cero o menos y ninguna baja lo cierra.
 */
export function marginHeadline(margin: number): string {
  if (margin <= -1) return "No cierra";
  const points = Math.round(Math.abs(margin) * 100);
  const text =
    points === 0 && margin !== 0 ? "<1 %" : `${integer.format(points)} %`;
  return margin >= 0 ? `Margen ${text}` : `Bajar ${text}`;
}

/** Lo primero que dice un caso: alquilar, lo que rinde; los demás, su margen. */
export function stressHeadline(
  stress: Pick<IndexStress, "rentYield" | "priceUsd" | "strict">,
): string {
  return stress.rentYield === null
    ? marginHeadline(
        (stress.strict.maxPurchaseUsd - stress.priceUsd) / stress.priceUsd,
      )
    : `Rinde ${yieldText(stress.rentYield)} neto`;
}

/**
 * El negocio y su titular sin el estrés completo, como los lee la línea del
 * mapa desde el índice de la corrida (`F15-03`): lo mismo que
 * `readBestUseVerdict` sin señales.
 */
export function bestUseLine(
  use: Pick<IndexBestUse, "best" | "discarded"> | null,
): { readonly kind: DealKind | null; readonly headline: string } {
  if (use === null || use.best === null)
    return { kind: null, headline: noBusinessText(use) };
  return { kind: use.best.kind, headline: stressHeadline(use.best.stress) };
}
