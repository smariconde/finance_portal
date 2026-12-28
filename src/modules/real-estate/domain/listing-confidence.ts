import type { Condition, PropertyType } from "./listing-capture";
import type { LocationPrecision } from "./location-precision";

/**
 * Cuánto se puede creer lo que dice un aviso (`listing-confidence-1.0.0`,
 * `F13-17`). Cinco controles, cada uno un hecho que se ve, nunca una
 * probabilidad:
 *
 * - **Ubicación precisa**: la dirección geocodificada o el pin propio del
 *   aviso (`location-precision-1.0.0`); una cuadra, un pin compartido o sólo
 *   el barrio no alcanzan.
 * - **Estado conocido**: el aviso publica si está a estrenar, bueno o a
 *   reciclar; sin estado, los casos presupuestan el alcance más barato
 *   —terminaciones— (`publishedConditionScope`), y desde `F15-01` la tarjeta
 *   dice si el veredicto cambia con la obra completa.
 * - **Ficha vista**: la extensión leyó la ficha además de la tarjeta.
 * - **Fotos**: al menos dos con huella (`photo-dhash-1.0.0`), lo que la
 *   deduplicación pide para afirmar que dos avisos son la misma casa.
 * - **Superficies coherentes**: cubierta publicada y, si hay total o terreno,
 *   que no contradigan la cubierta (un total menor, o una casa con más de
 *   cuatro plantas sobre su terreno). Un terreno, su superficie de terreno.
 *
 * La ficha es lo único que el barrido puede ir a buscar: un aviso sin ella
 * entra en la cola «verificar» (`listing-sweep-directives`).
 */
export const LISTING_CONFIDENCE_VERSION = "listing-confidence-1.0.0";

export const CONFIDENCE_CHECKS = [
  "location_precise",
  "condition_known",
  "detail_seen",
  "photos",
  "surfaces_coherent",
] as const;
export type ConfidenceCheck = (typeof CONFIDENCE_CHECKS)[number];

const PRECISE: ReadonlySet<LocationPrecision> = new Set([
  "address_geocoded",
  "portal_pin",
]);
const MIN_PHOTOS = 2;
/** Plantas que una casa o un PH puede tener sobre su terreno sin contradecirlo. */
const MAX_FLOORS_ON_LAND = 4;
const OWN_LOT: ReadonlySet<PropertyType> = new Set(["house", "ph"]);

export type ListingConfidence = {
  readonly version: typeof LISTING_CONFIDENCE_VERSION;
  readonly passed: readonly ConfidenceCheck[];
  readonly missing: readonly ConfidenceCheck[];
};

/**
 * Lo que dicen las superficies publicadas: cierran, se contradicen o falta la
 * que valúa. Que falte no es una contradicción (`F15-22`): la tarjeta de La Voz
 * no la trae y la ficha sí.
 */
export type SurfaceState = "coherent" | "contradictory" | "missing";

export function surfaceState(input: {
  readonly propertyType: PropertyType;
  readonly coveredAreaM2: string | null;
  readonly totalAreaM2: string | null;
  readonly landAreaM2: string | null;
}): SurfaceState {
  const covered =
    input.coveredAreaM2 === null ? null : Number(input.coveredAreaM2);
  const total = input.totalAreaM2 === null ? null : Number(input.totalAreaM2);
  const land = input.landAreaM2 === null ? null : Number(input.landAreaM2);
  const deciding = input.propertyType === "land" ? land : covered;
  if (deciding === null || !(deciding > 0)) return "missing";
  if (input.propertyType === "land" || covered === null) return "coherent";
  return (total === null || total >= covered) &&
    (!OWN_LOT.has(input.propertyType) ||
      land === null ||
      covered <= land * MAX_FLOORS_ON_LAND)
    ? "coherent"
    : "contradictory";
}

export function listingConfidence(input: {
  readonly precision: LocationPrecision | null;
  readonly condition: Condition;
  readonly detailSeen: boolean;
  readonly photoHashes: number;
  readonly propertyType: PropertyType;
  readonly coveredAreaM2: string | null;
  readonly totalAreaM2: string | null;
  readonly landAreaM2: string | null;
}): ListingConfidence {
  const results: Record<ConfidenceCheck, boolean> = {
    location_precise: input.precision !== null && PRECISE.has(input.precision),
    condition_known: input.condition !== "unknown",
    detail_seen: input.detailSeen,
    photos: input.photoHashes >= MIN_PHOTOS,
    surfaces_coherent: surfaceState(input) === "coherent",
  };
  return {
    version: LISTING_CONFIDENCE_VERSION,
    passed: CONFIDENCE_CHECKS.filter((check) => results[check]),
    missing: CONFIDENCE_CHECKS.filter((check) => !results[check]),
  };
}
