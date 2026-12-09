/** Los casos de un inmueble: vivir, los negocios y alquilar, en el orden en que se leen. */
export const DEAL_KINDS = [
  "livein",
  "flip",
  "rent",
  "develop",
  "expand",
  "parking",
] as const;
export type DealKind = (typeof DEAL_KINDS)[number];

/**
 * Los negocios: se compra, se hace algo y deja una ganancia. Alquilar es otra
 * decisión —una renta por año— y se lee aparte (`F13-32`).
 */
export const BUSINESS_KINDS = [
  "flip",
  "develop",
  "expand",
  "parking",
] as const satisfies readonly DealKind[];
export type BusinessKind = (typeof BUSINESS_KINDS)[number];
