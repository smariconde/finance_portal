import "server-only";

import { randomUUID } from "node:crypto";

import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import { readThesesToday } from "@/modules/real-estate/application/listing-theses";
import { readSweepDirectives } from "@/modules/real-estate/application/sweep-directive-reading";
import { CAPTURE_TOKEN_VARIABLE } from "@/modules/real-estate/domain/capture-token";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";

import {
  handleSweepDirectivesRequest,
  type SweepDirectivesLog,
} from "./handle-sweep-directives-request";
import { readUsdArsRates } from "./usd-ars-rates";

function logLine(entry: SweepDirectivesLog) {
  console.info(JSON.stringify({ scope: "sweep-directives", ...entry }));
}

async function directivesFor(source: RealEstatePortal) {
  const readAt = new Date().toISOString();
  const locationStore = getLocationStore();
  const [market, locations, rates, neighbors, landValues, portfolio, theses] =
    await Promise.all([
      loadListingMarket(getListingStore(), readAt),
      locationStore.listListingLocations(),
      readUsdArsRates(readAt),
      loadBarrioNeighbors(locationStore),
      loadLandValues(locationStore),
      getPortfolioStore().listAll(),
      getThesisStore().listLatest(),
    ]);
  const valuation = readListingValuation({
    market,
    locations,
    rates,
    neighbors,
    landValues,
  });
  const opportunities = readListingOpportunities({
    market,
    valuation,
    now: readAt,
    baseline: null,
    neighbors,
  });
  const thesisReadings = readThesesToday({
    theses,
    market,
    valuation,
    locations,
    rates,
    now: readAt,
    neighbors,
    portfolio,
    landValues,
  });
  return readSweepDirectives({
    source,
    market,
    opportunities,
    portfolio,
    theses: thesisReadings,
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
