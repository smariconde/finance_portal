import type { BarrioProperties } from "./cordoba-barrios";
import type { LayerFeature } from "./geo-geometry";
import { normalizeAddressText } from "./georef-addresses";

/**
 * El barrio que el aviso declara, leído contra la capa municipal
 * (`declared-barrio-1.0.0`, `F13-04`): sólo por nombre exacto, una vez
 * normalizado («B° Juniors», «Barrio Juniors» → `juniors`). Un nombre que la
 * capa no tiene —un country, «Talleres Oeste» contra «TALLERES (O)»— no
 * resuelve nada: nunca se adivina el barrio.
 */
export const DECLARED_BARRIO_VERSION = "declared-barrio-1.0.0";

/** La clave de la capa que correspondería al texto declarado, o `null`. */
export function declaredBarrioKey(text: string | null): string | null {
  if (text === null) return null;
  const key = normalizeAddressText(text).replace(/^(barrio|bo|b) /u, "");
  return key === "" ? null : key;
}

/**
 * El barrio de la capa con ese nombre declarado, o `null` si no hay uno solo.
 * Se prueba el nombre entero y sin «Barrio»: la capa tiene «BARRIO SINTÉTICO»
 * y avisos que dicen «B° Juniors».
 */
export function declaredBarrioIn(
  features: readonly LayerFeature<BarrioProperties>[],
  text: string | null,
): BarrioProperties | null {
  if (text === null) return null;
  const keys = new Set(
    [normalizeAddressText(text), declaredBarrioKey(text)].filter(
      (key): key is string => key !== null && key !== "",
    ),
  );
  const hits = features.filter((feature) =>
    keys.has(feature.properties.barrioKey),
  );
  return hits.length === 1 ? hits[0]!.properties : null;
}
