import {
  REAL_ESTATE_PORTAL_IDS,
  type RealEstatePortal,
} from "./listing-capture";

/**
 * En qué portales está publicada una casa (`F15-14`). La clave de un aviso
 * empieza con su portal, así que lo guardado nombra los portales sólo cuando
 * no es únicamente ése: una lista ausente quiere decir «el de la clave».
 */
export function portalOfKey(key: string): RealEstatePortal | null {
  const source = key.slice(0, key.indexOf("."));
  return REAL_ESTATE_PORTAL_IDS.find((portal) => portal === source) ?? null;
}

/** Los portales que se muestran de una casa; el del aviso principal, primero. */
export function shownPortals(
  key: string,
  portals: readonly RealEstatePortal[] | undefined,
): readonly RealEstatePortal[] {
  if (portals !== undefined) return portals;
  const own = portalOfKey(key);
  return own === null ? [] : [own];
}
