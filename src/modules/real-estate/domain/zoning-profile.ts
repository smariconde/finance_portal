import { floorsFromHeight } from "./buildable-envelope";
import {
  declaredZoningProfileOf,
  ZONING_PROFILES_VERSION,
  zoningGraphicUrlOf,
  type ProfileVariant,
} from "./declared-zoning-profiles";
import type { ZoningReading } from "./zoning-resolution";

/**
 * El perfil edificable de un lote (`zoning-profile-1.0.0`, `F15-12`): lo que
 * se dibuja en el croquis. Se calcula al leer, desde la zona guardada y los
 * perfiles declarados; no mueve ninguna envolvente ni ningún caso.
 *
 * - `stepped`: la zona tiene gráfico transcripto (`zoning-profiles-8256`).
 * - `box`: la zona publica altura y no tiene gráfico, o lo tiene sin
 *   transcribir (`graphic: "not_transcribed"`, el PDF manda): una caja de la
 *   altura publicada.
 * - `unavailable`: sin zona, o una zona que no publica altura (industrial,
 *   rural, institucional, convenios).
 *
 * El retiro de frente de una caja es «según Art. 9°», el de la calle: hasta
 * que se lea por parcela queda nombrado (`frontSetback: "by_street"`).
 */
export const ZONING_PROFILE_VERSION = "zoning-profile-1.0.0";

type Common = {
  readonly pattern: string;
  readonly fos: string | null;
  readonly fot: string | null;
  /** El PDF oficial, si la zona tiene uno solo. */
  readonly officialUrl: string | null;
};

export type ZoningProfile =
  | (Common & {
      readonly status: "stepped";
      readonly version: typeof ZONING_PROFILE_VERSION;
      readonly profilesVersion: typeof ZONING_PROFILES_VERSION;
      readonly graphic: number;
      readonly profile: string | null;
      readonly variants: readonly ProfileVariant[];
      /** Si la altura máxima de alguna variante es la que publica la capa. */
      readonly agreesWithLayer: boolean;
    })
  | (Common & {
      readonly status: "box";
      readonly version: typeof ZONING_PROFILE_VERSION;
      readonly heightM: number;
      readonly floors: number | null;
      readonly floorsBasis: "published" | "from_height" | null;
      readonly graphic: "none" | "not_transcribed";
      readonly frontSetback: "by_street";
    })
  | {
      readonly status: "unavailable";
      readonly reason: "zoning_unknown" | "height_not_published";
      readonly officialUrl: string | null;
    };

export function zoningProfileOf(zoning: ZoningReading): ZoningProfile {
  if (zoning.confidence === "unknown")
    return {
      status: "unavailable",
      reason: "zoning_unknown",
      officialUrl: null,
    };
  const { pattern, parameters } = zoning;
  const officialUrl = zoningGraphicUrlOf(pattern);
  const common = {
    pattern,
    fos: parameters.fos,
    fot: parameters.fot,
    officialUrl,
  };
  const layerHeight =
    parameters.heightMaxM === null ? null : Number(parameters.heightMaxM);

  const declared = declaredZoningProfileOf(pattern);
  if (declared !== null)
    return {
      ...common,
      status: "stepped",
      version: ZONING_PROFILE_VERSION,
      profilesVersion: ZONING_PROFILES_VERSION,
      graphic: declared.graphic,
      profile: declared.profile,
      variants: declared.variants,
      agreesWithLayer:
        layerHeight !== null &&
        declared.variants.some(
          (variant) => variant.tiers.at(-1)!.heightM === layerHeight,
        ),
    };

  if (layerHeight === null || !(layerHeight > 0))
    return {
      status: "unavailable",
      reason: "height_not_published",
      officialUrl,
    };
  const floors =
    parameters.floorsMax ?? floorsFromHeight(parameters.heightMaxM!);
  return {
    ...common,
    status: "box",
    version: ZONING_PROFILE_VERSION,
    heightM: layerHeight,
    floors,
    floorsBasis:
      parameters.floorsMax !== null
        ? "published"
        : floors !== null
          ? "from_height"
          : null,
    graphic: officialUrl === null ? "none" : "not_transcribed",
    frontSetback: "by_street",
  };
}
