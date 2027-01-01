import "server-only";

import type { ListingStore } from "@/modules/real-estate/application/listing-store";
import type { LocationStore } from "@/modules/real-estate/application/location-store";
import {
  assembleListingMarket,
  createListingRowSources,
} from "@/server/db/postgres-listing-store";
import {
  assembleLocationState,
  createLocationRowSources,
  landValuesFrom,
  listingLocationsFrom,
} from "@/server/db/postgres-location-store";

import type { CachedRowTables } from "./cached-row-tables";

type Database = Parameters<typeof createListingRowSources>[0];

/**
 * Las lecturas enteras de inmuebles sobre tablas leídas por huella (`F15-29`).
 * Son las mismas funciones de los almacenes, con las filas de la caché: los
 * avisos y las revisiones los comparten el mercado y la ubicación.
 */
export function createRealEstateRowReads(
  database: Database,
  rows: CachedRowTables,
): {
  readonly listings: Pick<ListingStore, "readMarket">;
  readonly locations: Pick<
    LocationStore,
    "readState" | "listListingLocations" | "listLandValueLookups"
  >;
} {
  const listing = createListingRowSources(database);
  const location = createLocationRowSources(database);
  const listings = () => rows.read(listing.listings, "re_listings");
  const revisions = () => rows.read(listing.revisions, "re_listing_revisions");
  const locations = () => rows.read(location.locations, "re_listing_locations");
  const landValues = () =>
    rows.read(location.landValues, "re_point_land_value_lookups");

  return {
    listings: {
      async readMarket() {
        const [listingTable, revisionTable, fingerprints] = await Promise.all([
          listings(),
          revisions(),
          rows.read(listing.fingerprints, "re_listing_photo_fingerprints"),
        ]);
        return assembleListingMarket(database, {
          listings: listingTable,
          revisions: revisionTable,
          fingerprints,
        });
      },
    },
    locations: {
      async readState() {
        const [revisionTable, locationTable, geocodes, parcels, land] =
          await Promise.all([
            revisions(),
            locations(),
            rows.read(location.geocodes, "re_address_geocodes"),
            rows.read(location.parcelLookups, "re_point_parcel_lookups"),
            landValues(),
          ]);
        return assembleLocationState(database, {
          revisions: revisionTable,
          locations: locationTable,
          geocodes,
          parcelLookups: parcels,
          landValues: land,
        });
      },
      async listListingLocations() {
        const [listingTable, locationTable] = await Promise.all([
          listings(),
          locations(),
        ]);
        return listingLocationsFrom(listingTable, locationTable);
      },
      async listLandValueLookups() {
        return landValuesFrom(await landValues());
      },
    },
  };
}
