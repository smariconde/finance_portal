import "server-only";

import {
  indexReadingOf,
  type IndexEntry,
  type PublishedIndex,
  type UnitDisplay,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  REAL_ESTATE_PORTAL_IDS,
  type RealEstatePortal,
} from "@/modules/real-estate/domain/listing-capture";
import { shownPortals } from "@/modules/real-estate/domain/listing-portals";
import type {
  IndexedRanked,
  IndexedReading,
  OpportunityReading,
  RankedOpportunity,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";

import { readRealEstateBaseline } from "./load-real-estate";

export type EvaluatedMarket = {
  readonly evaluation: PublishedIndex;
  /** El índice con «desde tu visita» calculado para esta visita. */
  readonly reading: IndexedReading &
    Pick<OpportunityReading, "baseline" | "staleGap">;
  readonly entryOf: (key: string) => IndexEntry | null;
  /** Clave de barrio → nombre como lo publica la Municipalidad. */
  readonly barrios: ReadonlyMap<string, string>;
};

/**
 * Lo que la lista y el mapa leen desde `F15-03`: el índice comprimido de la
 * última corrida de evaluación más la visita previa del owner, sin releer el
 * mercado ni las filas enteras. `null` mientras no hay una corrida de
 * `real-estate-evaluation-1.2.0`.
 */
export async function readEvaluatedMarket(
  readAt: string,
): Promise<EvaluatedMarket | null> {
  const [evaluation, baseline] = await Promise.all([
    getEvaluationStore().readIndex(),
    readRealEstateBaseline(readAt),
  ]);
  if (evaluation === null) return null;
  const entries = new Map(
    evaluation.index.entries.map((entry) => [entry.opportunity.key, entry]),
  );
  return {
    evaluation,
    reading: {
      ...indexReadingOf(evaluation.index, baseline, readAt),
      baseline,
      staleGap: evaluation.summary.staleGap,
    },
    entryOf: (key) => entries.get(key) ?? null,
    barrios: new Map(
      evaluation.summary.barrios.map(({ barrioKey, name }) => [
        barrioKey,
        name,
      ]),
    ),
  };
}

/** Los portales que tienen alguna casa en la corrida, en su orden declarado. */
export function publishedPortals(
  reading: IndexedReading,
): readonly RealEstatePortal[] {
  const seen = new Set(
    [...reading.ranked, ...reading.unranked].flatMap(
      (item) => item.traits?.portals ?? shownPortals(item.key, undefined),
    ),
  );
  return REAL_ESTATE_PORTAL_IDS.filter((portal) => seen.has(portal));
}

/** El aviso en su portal de cada casa que espera su ficha (`F15-22`). */
export async function readPortalUrls(
  runId: string,
  keys: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const units = await getEvaluationStore().readUnits(runId, keys);
  return new Map(
    [...units].flatMap(([key, { display }]) =>
      display.portalUrl === undefined ? [] : [[key, display.portalUrl]],
    ),
  );
}

/**
 * Las casas que se muestran, enteras: la fila de cada una en la corrida, con
 * las marcas de visita del índice. En el orden pedido; una que la corrida no
 * tenga (no debería pasar) queda afuera.
 */
export async function readShownOpportunities(
  runId: string,
  shown: readonly IndexedRanked[],
): Promise<{
  readonly items: readonly RankedOpportunity[];
  readonly displayOf: (key: string) => UnitDisplay | null;
  /** Desde qué corrida pasa la casa; `null` si no pasa. */
  readonly passingSinceOf: (key: string) => string | null;
}> {
  const units = await getEvaluationStore().readUnits(
    runId,
    shown.map((item) => item.key),
  );
  const items: RankedOpportunity[] = [];
  for (const item of shown) {
    const unit = units.get(item.key);
    if (unit === undefined || unit.opportunity.status !== "ranked") continue;
    items.push({ ...unit.opportunity, sinceVisit: item.sinceVisit });
  }
  return {
    items,
    displayOf: (key) => units.get(key)?.display ?? null,
    passingSinceOf: (key) => units.get(key)?.passingSince ?? null,
  };
}
