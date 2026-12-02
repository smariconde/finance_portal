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

export type BarrioCatalogEntry = {
  readonly barrioKey: string;
  readonly name: string;
};

/**
 * Los barrios de la última release de la capa municipal, uno por clave y
 * ordenados por nombre (`F13-17`): lo que una tesis puede elegir. Sin capa,
 * vacío.
 */
export async function loadBarrioCatalog(
  store: Pick<LocationStore, "readLayer">,
): Promise<readonly BarrioCatalogEntry[]> {
  const { release } = await store.readLayer("cordoba.barrios");
  if (release === null) return [];
  const byKey = new Map<string, string>();
  for (const feature of release.features)
    if (!byKey.has(feature.properties.barrioKey))
      byKey.set(
        feature.properties.barrioKey,
        displayBarrioName(feature.properties.name),
      );
  return [...byKey]
    .map(([barrioKey, name]) => ({ barrioKey, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** La capa publica los nombres en mayúsculas: «GENERAL PAZ» se lee «General Paz». */
export function displayBarrioName(name: string): string {
  return (
    name
      .toLocaleLowerCase("es")
      .replace(
        /(^|[\s(/-])(\p{L})/gu,
        (_, before: string, letter: string) =>
          `${before}${letter.toLocaleUpperCase("es")}`,
      )
      // «Manantiales II», no «Manantiales Ii».
      .replace(/(?<=\s)(i{1,3}|iv|vi{1,3}|ix|xi{0,3})(?=\s|$)/giu, (numeral) =>
        numeral.toUpperCase(),
      )
  );
}
