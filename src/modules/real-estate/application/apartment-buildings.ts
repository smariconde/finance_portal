import type { LayerFeature } from "../domain/geo-geometry";
import type { ApartmentCellProperties } from "../domain/parking-demand";
import type { LocationStore } from "./location-store";

export type ApartmentCells = readonly LayerFeature<ApartmentCellProperties>[];

/**
 * Los edificios en PH de la última release (`parking-demand-1.0.0`). `null` sin
 * capa bajada: la demanda queda desconocida, nunca en cero.
 */
export async function loadApartmentCells(
  store: Pick<LocationStore, "readLayer">,
): Promise<ApartmentCells | null> {
  const { release } = await store.readLayer("idecor.edificios-ph");
  return release?.features ?? null;
}
