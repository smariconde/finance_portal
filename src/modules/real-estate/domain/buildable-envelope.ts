import {
  createDecimalOperations,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";

import type { ProfileVariant } from "./declared-zoning-profiles";
import type { ZoningParameters } from "./zoning-resolution";

/**
 * Cuántos metros se pueden construir en un lote (`buildable-envelope-1.0.0`,
 * ADR 0089, Decisión 7; modelo §9):
 *
 * ```
 * planta_max  = fos × area
 * total_fot   = fot × area
 * por_altura  = planta_max × plantas
 * construible = min(total_fot, por_altura)
 * ```
 *
 * Las plantas son las que publica la capa («Planta Baja + 2 pisos» = 3). Sin
 * ese texto salen de la altura con 3,5 m de planta baja y 2,8 m por piso
 * (`floors_from_height`), una convención propia: sobre los pares altura–pisos
 * de la 8256 reproduce 9 de 11 (10,5 → 3, 23,5 → 8, 38,5 → 13…). La fórmula de
 * la ADR sin esa calibración daba alturas imposibles. El área central publica
 * altura y pisos pero no FOT: ahí manda la altura, y una zona sin altura usa
 * sólo el FOT. Sin FOS no hay envolvente.
 *
 * La sensibilidad mueve el FOT ±0,3, porque un FOT mal leído es el error que
 * más cambia el caso de desarrollo. Todo sale en m² con dos decimales.
 *
 * `1.1.0` (`F15-13`): donde la zona tiene perfil escalonado transcripto
 * (`zoning-profiles-8256-1.0.0`), la cota por altura ya no es la planta máxima
 * por todas las plantas. Cada planta (planta baja de 3,5 m y pisos de 2,8 m)
 * se retira lo que dice su escalón, o el plano a 45° desde la altura de la
 * línea si el perfil lo tiene, y su planta se achica en esa proporción sobre un
 * fondo esquemático de `PROFILE_DEPTH_M` (el mismo del croquis). Un retiro
 * desde el eje de calle se cuenta desde la línea restando media calle de
 * `STREET_HALF_WIDTH_M`. Con dos variantes vale la que deja más; la torre de
 * perímetro libre (B) no se cuenta, porque sus retiros dependen del ancho del
 * lote. Medido el 2026-12-19: manda la altura en unas 35 casas y terrenos.
 */
export const BUILDABLE_ENVELOPE_VERSION = "buildable-envelope-1.1.0";
export const GROUND_FLOOR_HEIGHT_M = "3.5";
export const TYPICAL_FLOOR_HEIGHT_M = "2.8";
export const FOT_SENSITIVITY = "0.3";
/** El fondo esquemático de lo edificado sobre el que se mide un retiro. */
export const PROFILE_DEPTH_M = 20;
/** Media calle: un retiro «a 12 m del eje» queda a 4 m de la línea. */
export const STREET_HALF_WIDTH_M = 8;

export class BuildableEnvelopeError extends Error {
  constructor(
    readonly code: string,
    readonly subjects: readonly string[],
  ) {
    super(code);
    this.name = "BuildableEnvelopeError";
  }
}

const { parseDecimal, toFixedScale } = createDecimalOperations(
  (code, _message, subjects) => new BuildableEnvelopeError(code, subjects),
);

export type EnvelopeAreaBasis =
  "parcel" | "parcel_unverified" | "declared_land";

export type BuildableEnvelope =
  | {
      readonly status: "computed";
      readonly areaBasis: EnvelopeAreaBasis;
      readonly landAreaM2: string;
      readonly footprintMaxM2: string;
      /** El FOT publicado, en la misma forma que las filas de la sensibilidad. */
      readonly fot: string | null;
      readonly fotMaxM2: string | null;
      readonly floors: number | null;
      readonly floorsBasis: "published" | "from_height" | "profile" | null;
      /**
       * Sólo cuando la cota por altura sale planta por planta con los retiros
       * del perfil escalonado (`1.1.0`). Ausente es la caja de `1.0.0`, así la
       * envolvente de una zona sin perfil queda igual y no mueve ningún hash.
       */
      readonly heightBasis?: "stepped_profile";
      readonly heightBoundM2: string | null;
      readonly buildableM2: string;
      /** Qué límite decide: el FOT o la altura. */
      readonly binding: "fot" | "height";
      readonly sensitivity: readonly {
        readonly fot: string;
        readonly buildableM2: string;
      }[];
    }
  | {
      readonly status: "unavailable";
      readonly reason:
        | "land_area_missing"
        | "zoning_unknown"
        | "fos_not_published"
        | "fot_and_height_not_published";
    };

const m2 = (value: Dec, path: string) => toFixedScale(value, 2, path);

/** Plantas desde la altura, con la convención de 3,5 + 2,8 m. */
export function floorsFromHeight(heightMaxM: string): number | null {
  const height = parseDecimal(heightMaxM, "heightMaxM");
  const ground = parseDecimal(GROUND_FLOOR_HEIGHT_M, "ground");
  if (height.lessThan(ground)) return null;
  return (
    height
      .minus(ground)
      .div(parseDecimal(TYPICAL_FLOOR_HEIGHT_M, "typical"))
      .floor()
      .toNumber() + 1
  );
}

/** La altura del techo de la planta `floor` (1 es la planta baja). */
function floorTopM(floor: number): number {
  return (
    Number(GROUND_FLOOR_HEIGHT_M) + Number(TYPICAL_FLOOR_HEIGHT_M) * (floor - 1)
  );
}

/**
 * Cuántas plantas máximas equivale un perfil escalonado: la suma, planta por
 * planta, de lo que queda de planta después de su retiro. `null` para la torre
 * de perímetro libre.
 */
export function steppedPlates(variant: ProfileVariant): {
  readonly floors: number;
  readonly plates: number;
} | null {
  if (variant.freePerimeter) return null;
  const [line] = variant.tiers;
  let plates = 0;
  let floor = 0;
  variant.tiers.forEach((tier, index) => {
    const fromLine =
      tier.setbackBasis === "street_axis"
        ? Math.max(0, tier.setbackM - STREET_HALF_WIDTH_M)
        : tier.setbackM;
    for (floor += 1; floor <= tier.floors; floor += 1) {
      const plane =
        index > 0 && variant.plane45 === "from_line_top"
          ? Math.max(0, floorTopM(floor) - line!.heightM)
          : 0;
      const setback = index === 0 ? 0 : Math.max(fromLine, plane);
      plates += Math.max(0, 1 - setback / PROFILE_DEPTH_M);
    }
    floor = tier.floors;
  });
  return { floors: variant.tiers.at(-1)!.floors, plates };
}

/** La variante que deja más plantas equivalentes, o `null` sin ninguna contable. */
function bestStepped(
  variants: readonly ProfileVariant[],
): { readonly floors: number; readonly plates: number } | null {
  let best: { floors: number; plates: number } | null = null;
  for (const variant of variants) {
    const reading = steppedPlates(variant);
    if (reading !== null && (best === null || reading.plates > best.plates))
      best = reading;
  }
  return best;
}

export function buildableEnvelope(input: {
  readonly landAreaM2: string | null;
  readonly areaBasis: EnvelopeAreaBasis | null;
  readonly parameters: ZoningParameters | null;
  /** Las variantes del perfil escalonado de la zona, si está transcripto. */
  readonly profile?: readonly ProfileVariant[] | null;
}): BuildableEnvelope {
  if (input.parameters === null)
    return { status: "unavailable", reason: "zoning_unknown" };
  if (input.landAreaM2 === null || input.areaBasis === null)
    return { status: "unavailable", reason: "land_area_missing" };
  const { fos, fot, heightMaxM, floorsMax } = input.parameters;
  if (fos === null)
    return { status: "unavailable", reason: "fos_not_published" };

  const area = parseDecimal(input.landAreaM2, "landAreaM2");
  const footprint = parseDecimal(fos, "fos").times(area);
  const stepped = input.profile == null ? null : bestStepped(input.profile);
  const floors =
    stepped?.floors ??
    floorsMax ??
    (heightMaxM === null ? null : floorsFromHeight(heightMaxM));
  const floorsBasis =
    stepped !== null
      ? "profile"
      : floorsMax !== null
        ? "published"
        : floors !== null
          ? "from_height"
          : null;
  const heightBound =
    stepped !== null
      ? footprint.times(parseDecimal(stepped.plates.toFixed(6), "plates"))
      : floors === null
        ? null
        : footprint.times(floors);
  if (fot === null && heightBound === null)
    return { status: "unavailable", reason: "fot_and_height_not_published" };

  const atFot = (factor: Dec): { value: Dec; binding: "fot" | "height" } => {
    const byFot = factor.times(area);
    return heightBound !== null && heightBound.lessThan(byFot)
      ? { value: heightBound, binding: "height" }
      : { value: byFot, binding: "fot" };
  };

  let buildable: { value: Dec; binding: "fot" | "height" };
  const sensitivity: { fot: string; buildableM2: string }[] = [];
  if (fot === null) buildable = { value: heightBound!, binding: "height" };
  else {
    const factor = parseDecimal(fot, "fot");
    buildable = atFot(factor);
    const step = parseDecimal(FOT_SENSITIVITY, "sensitivity");
    for (const moved of [factor.minus(step), factor, factor.plus(step)]) {
      if (!moved.greaterThan(0)) continue;
      sensitivity.push({
        fot: moved.toFixed(),
        buildableM2: m2(atFot(moved).value, "sensitivity"),
      });
    }
  }

  return {
    status: "computed",
    areaBasis: input.areaBasis,
    landAreaM2: input.landAreaM2,
    footprintMaxM2: m2(footprint, "footprintMaxM2"),
    fot: fot === null ? null : parseDecimal(fot, "fot").toFixed(),
    fotMaxM2:
      fot === null ? null : m2(parseDecimal(fot, "fot").times(area), "fot"),
    floors,
    floorsBasis,
    ...(stepped === null ? {} : { heightBasis: "stepped_profile" as const }),
    heightBoundM2: heightBound === null ? null : m2(heightBound, "heightBound"),
    buildableM2: m2(buildable.value, "buildableM2"),
    binding: buildable.binding,
    sensitivity,
  };
}
