import { landValueIndexes } from "../domain/land-value";
import type { LocationStore } from "./location-store";

/**
 * El valor de la tierra de cada punto consultado (`land-value-index-1.0.0`),
 * por `pointKey`: lo que el valor de referencia y el caso de desarrollo leen.
 * Sólo lee lo guardado; no abre red.
 */
export async function loadLandValues(
  store: Pick<LocationStore, "listLandValueLookups">,
): Promise<ReadonlyMap<string, number>> {
  return landValueIndexes(await store.listLandValueLookups());
}
