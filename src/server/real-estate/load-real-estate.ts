import "server-only";

import { loadApartmentCells } from "@/modules/real-estate/application/apartment-buildings";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { readUnitDeals } from "@/modules/real-estate/application/listing-deals";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import {
  dealParameters,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";
import type { OpportunityReading } from "@/modules/real-estate/domain/opportunity-ranking";
import { visitBaseline } from "@/modules/surface-visits/domain/surface-visit";
import { getDealSettingsStore } from "@/server/persistence/get-deal-settings-store";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getSurfaceVisitRepository } from "@/server/persistence/get-surface-visit-repository";

import { readUsdArsRates } from "./usd-ars-rates";

/**
 * Lo guardado que lee toda superficie de inmuebles —las casas, dónde están, su
 * valor de referencia, la cartera y los parámetros del owner—, en un solo corte. Sólo lee.
 */
export async function loadRealEstate(now: string) {
  const locationStore = getLocationStore();
  const [
    market,
    locations,
    rates,
    neighbors,
    landValues,
    apartments,
    portfolio,
    settings,
  ] = await Promise.all([
    loadListingMarket(getListingStore(), now),
    locationStore.listListingLocations(),
    readUsdArsRates(now),
    loadBarrioNeighbors(locationStore),
    loadLandValues(locationStore),
    loadApartmentCells(locationStore),
    getPortfolioStore().listAll(),
    getDealSettingsStore().readLatest(),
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
    apartments,
    portfolio,
    parameters: dealParameters(settings?.settings ?? NO_SETTINGS),
    valuation,
  };
}

export type RealEstate = Awaited<ReturnType<typeof loadRealEstate>>;

/** Las casas en venta con su mejor negocio y su renta: lo que leen la lista, el mapa y el barrido. */
export function opportunitiesOf(
  data: RealEstate,
  baseline: string | null,
  onDeals?: Parameters<typeof readUnitDeals>[1],
): OpportunityReading {
  return readListingOpportunities({
    ...data,
    baseline,
    unitDeals: readUnitDeals(data, onDeals),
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
