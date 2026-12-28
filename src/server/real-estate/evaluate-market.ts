import "server-only";

import { assistantRowsOf } from "@/modules/owner-mcp/application/properties-dataset";
import { readBarrioPrices } from "@/modules/real-estate/application/barrio-map";
import { evaluationTodayOf } from "@/modules/real-estate/application/evaluation-today";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { readPortfolioView } from "@/modules/real-estate/application/portfolio-view";
import { readRecentPriceCuts } from "@/modules/real-estate/application/recent-price-cuts";
import type { EvaluationInputs } from "@/modules/real-estate/application/real-estate-evaluation-job";
import {
  evaluationPayloadOf,
  type EvaluationSummary,
} from "@/modules/real-estate/application/real-estate-evaluation";
import { readSweepDirectives } from "@/modules/real-estate/application/sweep-directive-reading";
import {
  evidenceRentals,
  unitEvidenceOf,
  type UnitEvidence,
} from "@/modules/real-estate/application/unit-evidence";
import { REAL_ESTATE_PORTALS } from "@/modules/real-estate/domain/listing-capture";
import { getThesisStore } from "@/server/persistence/get-thesis-store";

import { loadRealEstate, opportunitiesOf } from "./load-real-estate";

/**
 * Lo que publica una corrida (`F15-03`): el mercado leído una vez con las
 * mismas funciones que el render —el ranking sin visita previa, las tesis, la
 * cartera, las bajas de la semana y lo que el barrido pide por portal—.
 */
export const evaluateMarket: EvaluationInputs = async ({
  evaluatedAt,
  previous,
}) => {
  const [data, theses] = await Promise.all([
    loadRealEstate(evaluatedAt),
    getThesisStore().listLatest(),
  ]);
  const evidence = new Map<string, UnitEvidence>();
  const opportunities = opportunitiesOf(data, null, (key, deals) =>
    evidence.set(key, unitEvidenceOf(data, key, deals)),
  );
  const thesesToday = readThesesToday({ ...data, theses });
  const directives: Partial<
    Record<
      (typeof REAL_ESTATE_PORTALS)[number]["sourceId"],
      EvaluationSummary["directives"][keyof EvaluationSummary["directives"]]
    >
  > = {};
  for (const portal of REAL_ESTATE_PORTALS)
    directives[portal.sourceId] = readSweepDirectives({
      source: portal.sourceId,
      market: data.market,
      opportunities,
      portfolio: data.portfolio,
      theses: thesesToday,
    });
  const payload = evaluationPayloadOf({
    evaluatedAt,
    market: data.market,
    locations: data.locations,
    opportunities,
    barrioPrices: readBarrioPrices(data),
    directives,
    today: evaluationTodayOf({
      market: data.market,
      theses: thesesToday,
      portfolio: readPortfolioView(data),
      recentCuts: readRecentPriceCuts(data),
    }),
    previous,
  });
  // Las filas de `properties` del asistente, de la misma lectura (`1.3.0`).
  return {
    ...payload,
    assistantRows: assistantRowsOf(payload, evidenceRentals(data)),
    evidence,
  };
};
