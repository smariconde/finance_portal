import "server-only";

import { randomUUID } from "node:crypto";

import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { readSweepDirectives } from "@/modules/real-estate/application/sweep-directive-reading";
import { CAPTURE_TOKEN_VARIABLE } from "@/modules/real-estate/domain/capture-token";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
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

async function directivesFor(source: RealEstatePortal) {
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
