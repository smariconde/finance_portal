import type { BarrioNeighbors } from "../domain/avm-comparable";
import { barrioNeighbors } from "../domain/barrio-adjacency";
import type { LocationStore } from "./location-store";

/** Una release de la capa da siempre los mismos vecinos: se calculan una vez. */
let cached: {
  readonly releaseId: string;
  readonly neighbors: BarrioNeighbors;
} | null = null;

/**
 * Los barrios que se tocan según la última release de la capa municipal
 * (`barrio-adjacency-1.0.0`). Sin capa, el mapa vacío: el barrio se contrae
 * hacia la ciudad como antes, sin inventar vecinos.
 */
export async function loadBarrioNeighbors(
  store: Pick<LocationStore, "readLayer">,
): Promise<BarrioNeighbors> {
  const { release } = await store.readLayer("cordoba.barrios");
  if (release === null) return new Map();
  if (cached?.releaseId === release.releaseId) return cached.neighbors;
  const neighbors = barrioNeighbors(release.features);
  cached = { releaseId: release.releaseId, neighbors };
  return neighbors;
}
