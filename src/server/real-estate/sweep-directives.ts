import "server-only";

import { randomUUID } from "node:crypto";

import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { readSweepDirectives } from "@/modules/real-estate/application/sweep-directive-reading";
import { CAPTURE_TOKEN_VARIABLE } from "@/modules/real-estate/domain/capture-token";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";

import {
  handleSweepDirectivesRequest,
  type SweepDirectivesLog,
} from "./handle-sweep-directives-request";
import { loadRealEstate, opportunitiesOf } from "./load-real-estate";

function logLine(entry: SweepDirectivesLog) {
  console.info(JSON.stringify({ scope: "sweep-directives", ...entry }));
}

/**
 * Desde `F15-03` las directivas salen de la última corrida de evaluación, que
 * ya las calculó con el mismo corte que la lista; sin ninguna corrida, del
 * mercado leído ahora.
 */
async function directivesFor(source: RealEstatePortal) {
  // El índice trae el resumen: decenas de KB en vez de las filas enteras.
  const evaluation = await getEvaluationStore().readIndex();
  const stored = evaluation?.summary.directives[source];
  if (stored !== undefined) return stored;
  return liveDirectivesFor(source);
}

async function liveDirectivesFor(source: RealEstatePortal) {
  const [data, theses] = await Promise.all([
    loadRealEstate(new Date().toISOString()),
    getThesisStore().listLatest(),
  ]);
  return readSweepDirectives({
    source,
    market: data.market,
    opportunities: opportunitiesOf(data, null),
    portfolio: data.portfolio,
    theses: readThesesToday({ ...data, theses }),
  });
}

/** La raíz de composición del endpoint: el health ya se resolvió en el request. */
export function serveSweepDirectives(
  request: Request,
  health: ConfigHealth,
): Promise<Response> {
  const token = parseMcpAccessToken(process.env[CAPTURE_TOKEN_VARIABLE]);
  return handleSweepDirectivesRequest(request, {
    health,
    tokenDigest: token.ok ? token.digest : null,
    budget: {
      consume: (sourceId, now) => getSourceBudgetStore().consume(sourceId, now),
    },
    directives: directivesFor,
    requestId: randomUUID(),
    clock: () => new Date().toISOString(),
    log: logLine,
  });
}
