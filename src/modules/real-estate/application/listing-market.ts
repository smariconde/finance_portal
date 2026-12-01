import {
  findListingMatches,
  type DedupListing,
  type DedupMatch,
} from "../domain/listing-dedup";
import { listingAges, type SequenceAnchor } from "../domain/listing-age";
import { DECLARED_SEQUENCE_ANCHORS } from "../domain/declared-sequence-anchors";
import {
  staleness,
  unitHistory,
  type Staleness,
  type UnitHistory,
} from "../domain/listing-price-history";
import {
  listingUnits,
  type ListingUnits,
  type OwnerMatchDecision,
} from "../domain/listing-units";
import { listingSlug } from "../domain/listing-view";
import type {
  ListingMarket,
  ListingStore,
  MarketListing,
} from "./listing-store";

/**
 * El mercado leído entero (`F13-05`): qué avisos son la misma casa y el
 * historial de cada unidad. Todo se calcula al leer, sobre lo guardado; no
 * abre red ni escribe.
 */
export type ListingMarketReading = {
  readonly listings: ReadonlyMap<string, MarketListing>;
  readonly units: ListingUnits;
  readonly histories: ReadonlyMap<string, UnitHistory>;
  readonly staleness: ReadonlyMap<string, Staleness>;
  readonly matches: readonly DedupMatch[];
  /** El primer avistaje de cualquier aviso: desde cuándo barre el portal. */
  readonly coverageStart: string | null;
};

export function dedupListingOf(listing: MarketListing): DedupListing {
  const facts = listing.revisions.at(-1)!.facts;
  return {
    key: listingSlug(listing.source, listing.externalId),
    source: listing.source,
    agency: facts.agency,
    operation: facts.operation,
    propertyType: facts.propertyType,
    priceAmount: facts.priceAmount,
    priceCurrency: facts.priceCurrency,
    coveredAreaM2: facts.coveredAreaM2,
    landAreaM2: facts.landAreaM2,
    rooms: facts.rooms,
    bedrooms: facts.bedrooms,
    latitude: facts.latitude,
    longitude: facts.longitude,
    descriptionSimhash: facts.descriptionSimhash,
    photoDhashes: listing.photoDhashes,
  };
}

export function readListingMarket(
  market: ListingMarket,
  now: string,
  anchors: readonly SequenceAnchor[] = DECLARED_SEQUENCE_ANCHORS,
): ListingMarketReading {
  const byKey = new Map(
    market.listings.map((listing) => [
      listingSlug(listing.source, listing.externalId),
      listing,
    ]),
  );
  const matches = findListingMatches(market.listings.map(dedupListingOf));
  const decisions: OwnerMatchDecision[] = market.decisions.map((stored) => {
    const a = listingSlug(stored.a.source, stored.a.externalId);
    const b = listingSlug(stored.b.source, stored.b.externalId);
    return a < b
      ? { a, b, decision: stored.decision, decidedAt: stored.decidedAt }
      : { a: b, b: a, decision: stored.decision, decidedAt: stored.decidedAt };
  });
  const units = listingUnits({ keys: [...byKey.keys()], matches, decisions });

  const coverageStart =
    market.listings.length === 0
      ? null
      : market.listings
          .map((listing) => listing.firstSeenAt)
          .reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));

  const ages = listingAges({
    listings: [...byKey].map(([key, listing]) => ({
      key,
      source: listing.source,
      firstSeenAt: listing.firstSeenAt,
      portalSequence: listing.portalSequence,
    })),
    anchors,
  });

  const histories = new Map<string, UnitHistory>();
  for (const [unit, members] of units.members) {
    histories.set(
      unit,
      unitHistory({
        members: members.map((key) => {
          const listing = byKey.get(key)!;
          return {
            key,
            source: listing.source,
            firstSeenAt: listing.firstSeenAt,
            lastSeenAt: listing.lastSeenAt,
            revisions: listing.revisions,
            age: ages.get(key),
          };
        }),
        now,
        coverageStart: coverageStart ?? now,
      }),
    );
  }
  const staleOf = staleness({
    units: [...histories.values()],
    now,
    coverageStart: coverageStart ?? now,
  });
  const stale = new Map(
    [...histories].map(([unit, history]) => [unit, staleOf(history)]),
  );

  return {
    listings: byKey,
    units,
    histories,
    staleness: stale,
    matches,
    coverageStart,
  };
}

export async function loadListingMarket(
  store: Pick<ListingStore, "readMarket">,
  now: string,
): Promise<ListingMarketReading> {
  return readListingMarket(await store.readMarket(), now);
}
