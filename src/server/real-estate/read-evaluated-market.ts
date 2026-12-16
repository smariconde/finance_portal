import "server-only";

import {
  displaysByKey,
  opportunityReadingOf,
  type PublishedEvaluation,
  type UnitDisplay,
} from "@/modules/real-estate/application/real-estate-evaluation";
import type { OpportunityReading } from "@/modules/real-estate/domain/opportunity-ranking";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";

import { readRealEstateBaseline } from "./load-real-estate";

export type EvaluatedMarket = {
  readonly evaluation: PublishedEvaluation;
  /** La lista con «desde tu visita» calculado para esta visita. */
  readonly reading: OpportunityReading;
  readonly displayOf: (key: string) => UnitDisplay | null;
  /** Clave de barrio → nombre como lo publica la Municipalidad. */
  readonly barrios: ReadonlyMap<string, string>;
};

/**
 * Lo que la lista y el mapa leen desde `F15-03`: la última corrida de
 * evaluación más la visita previa del owner, sin releer el mercado. `null`
 * mientras no hay ninguna corrida todavía.
 */
export async function readEvaluatedMarket(
  readAt: string,
): Promise<EvaluatedMarket | null> {
  const [evaluation, baseline] = await Promise.all([
    getEvaluationStore().readLatest(),
    readRealEstateBaseline(readAt),
  ]);
  if (evaluation === null) return null;
  const displays = displaysByKey(evaluation);
  return {
    evaluation,
    reading: opportunityReadingOf(evaluation, baseline),
    displayOf: (key) => displays.get(key) ?? null,
    barrios: new Map(
      evaluation.summary.barrios.map(({ barrioKey, name }) => [
        barrioKey,
        name,
      ]),
    ),
  };
}
