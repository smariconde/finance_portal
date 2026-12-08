/** Los casos de un inmueble: vivir y los negocios, en el orden en que se leen. */
export const DEAL_KINDS = [
  "livein",
  "flip",
  "rent",
  "develop",
  "expand",
  "parking",
] as const;
export type DealKind = (typeof DEAL_KINDS)[number];
