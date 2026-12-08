import "server-only";

import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { readBestUses } from "@/modules/real-estate/application/listing-deals";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import type { OpportunityReading } from "@/modules/real-estate/domain/opportunity-ranking";
import { visitBaseline } from "@/modules/surface-visits/domain/surface-visit";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getSurfaceVisitRepository } from "@/server/persistence/get-surface-visit-repository";

import { readUsdArsRates } from "./usd-ars-rates";

/**
 * Lo guardado que lee toda superficie de inmuebles —las casas, dónde están, su
 * valor de referencia y la cartera—, en un solo corte. Sólo lee.
 */
export async function loadRealEstate(now: string) {
  const locationStore = getLocationStore();
  const [market, locations, rates, neighbors, landValues, portfolio] =
    await Promise.all([
      loadListingMarket(getListingStore(), now),
      locationStore.listListingLocations(),
      readUsdArsRates(now),
      loadBarrioNeighbors(locationStore),
      loadLandValues(locationStore),
      getPortfolioStore().listAll(),
    ]);
  const valuation = readListingValuation({
    market,
    locations,
    rates,
    neighbors,
    landValues,
  });
  return {
    now,
    market,
    locations,
    rates,
    neighbors,
    landValues,
    portfolio,
    valuation,
  };
}

export type RealEstate = Awaited<ReturnType<typeof loadRealEstate>>;

/** Las casas en venta con su mejor uso: lo que leen la lista, el mapa y el barrido. */
export function opportunitiesOf(
  data: RealEstate,
  baseline: string | null,
): OpportunityReading {
  return readListingOpportunities({
    ...data,
    baseline,
    bestUses: readBestUses(data),
  });
}

/** La visita anterior del owner a los inmuebles; sin ella no se marca nada. */
export async function readRealEstateBaseline(
  now: string,
): Promise<string | null> {
  try {
    return visitBaseline(
      await getSurfaceVisitRepository().read("inmuebles"),
      now,
    );
  } catch (error) {
    console.error(
      "real estate visit read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return null;
  }
}
