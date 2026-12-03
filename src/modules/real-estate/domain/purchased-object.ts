import type { PropertyType } from "./listing-capture";
import type { LocationReading } from "./listing-location";

/**
 * Qué se compra (`purchased-object-1.0.0`, `F13-19`): la parcela entera, una
 * unidad en propiedad horizontal, una cochera o no se sabe. Es un hecho con su
 * evidencia, no un supuesto del tipo de aviso cuando IDECOR dice otra cosa.
 *
 * IDECOR publica el régimen en el `Estado` de la parcela: `EDIFICADO PH`,
 * `EDIFICADO NoPH` o `BALDIO` (medido en Production el 2026-12-02: 182, 416 y
 * 46 puntos). Sólo una parcela **afirmada** habla de este aviso
 * (`parcel-match-1.0.0`: `matched` para casa, PH y terreno, `building_parcel`
 * para una unidad en un edificio); un punto por cuadra o un pin compartido
 * suele caer en la del vecino, y ahí manda el tipo (decisión del owner con la
 * tabla, 2026-12-02):
 *
 * - casa o terreno: la parcela entera, salvo que la parcela afirmada sea PH;
 * - PH: una unidad, salvo que la parcela afirmada no sea PH (`NoPH` o baldío
 *   con la superficie del aviso): entonces se compra la parcela entera;
 * - departamento: una unidad siempre (un edificio `NoPH` sin régimen inscripto
 *   no vuelve parcela un departamento);
 * - oficina o local: una unidad si el edificio afirmado es PH; si no, no se
 *   sabe (un local puede ser la parcela o una unidad);
 * - cochera: una cochera.
 */
export const PURCHASED_OBJECT_VERSION = "purchased-object-1.0.0";

export type PurchasedObjectKind =
  "whole_parcel" | "horizontal_property_unit" | "parking" | "unknown";

/**
 * De dónde sale: la parcela afirmada de IDECOR o el tipo de aviso. `unknown`
 * no tiene base: dice por qué.
 */
export type PurchasedObjectBasis = "idecor_parcel" | "listing_type";

export type PurchasedObject =
  | {
      readonly kind: Exclude<PurchasedObjectKind, "unknown">;
      readonly basis: PurchasedObjectBasis;
      /** La nomenclatura y el estado de IDECOR cuando la base es la parcela. */
      readonly parcel: {
        readonly nomenclature: string;
        readonly state: string;
      } | null;
    }
  | {
      readonly kind: "unknown";
      readonly reason: "unit_or_parcel";
    };

type ParcelRegime = "ph" | "not_ph";

/** El régimen que dice el estado; otro texto no dice nada. */
export function parcelRegime(state: string | null): ParcelRegime | null {
  if (state === null) return null;
  const normalized = state.trim().toUpperCase().replace(/\s+/gu, " ");
  if (normalized === "EDIFICADO PH") return "ph";
  if (normalized === "EDIFICADO NOPH" || normalized === "BALDIO")
    return "not_ph";
  return null;
}

/** La parcela afirmada del aviso y su régimen, si IDECOR lo publica. */
function affirmedRegime(
  location: LocationReading | null,
): { regime: ParcelRegime; nomenclature: string; state: string } | null {
  if (location === null) return null;
  const { status, candidate } = location.parcel;
  if (candidate === null) return null;
  if (status !== "matched" && status !== "building_parcel") return null;
  const regime = parcelRegime(candidate.state);
  if (regime === null) return null;
  return {
    regime,
    nomenclature: candidate.nomenclature,
    state: candidate.state!,
  };
}

export function purchasedObjectOf(input: {
  readonly propertyType: PropertyType;
  readonly location: LocationReading | null;
}): PurchasedObject {
  const affirmed = affirmedRegime(input.location);
  const fromParcel = (
    kind: "whole_parcel" | "horizontal_property_unit",
  ): PurchasedObject => ({
    kind,
    basis: "idecor_parcel",
    parcel: { nomenclature: affirmed!.nomenclature, state: affirmed!.state },
  });
  const byType = (
    kind: Exclude<PurchasedObjectKind, "unknown">,
  ): PurchasedObject => ({ kind, basis: "listing_type", parcel: null });

  switch (input.propertyType) {
    case "house":
    case "land":
    case "ph":
      if (affirmed !== null)
        return fromParcel(
          affirmed.regime === "ph"
            ? "horizontal_property_unit"
            : "whole_parcel",
        );
      return byType(
        input.propertyType === "ph"
          ? "horizontal_property_unit"
          : "whole_parcel",
      );
    case "apartment":
      return affirmed?.regime === "ph"
        ? fromParcel("horizontal_property_unit")
        : byType("horizontal_property_unit");
    case "office":
    case "retail":
      return affirmed?.regime === "ph"
        ? fromParcel("horizontal_property_unit")
        : { kind: "unknown", reason: "unit_or_parcel" };
    case "parking":
      return byType("parking");
    default:
      return { kind: "unknown", reason: "unit_or_parcel" };
  }
}

/** Demoler y desarrollar (y ampliar, `F13-22`) piden la parcela entera. */
export function ownsWholeParcel(object: PurchasedObject): boolean {
  return object.kind === "whole_parcel";
}
