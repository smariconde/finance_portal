import {
  findListingMatches,
  type DedupListing,
  type DedupMatch,
} from "../domain/listing-dedup";
import { listingAges, type SequenceAnchor } from "../domain/listing-age";
import { DECLARED_SEQUENCE_ANCHORS } from "../domain/declared-sequence-anchors";
import {
  exclusionStateOf,
  type ExclusionProposal,
  type ExclusionState,
} from "../domain/listing-exclusion";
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
import { portalOfKey } from "../domain/listing-portals";
import type { RealEstatePortal, SellerTag } from "../domain/listing-capture";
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
  /** Los avisos que son mercado: sin los que el owner excluyó (`F13-26`). */
  readonly listings: ReadonlyMap<string, MarketListing>;
  /** Los que el owner excluyó, fuera de todo lo demás; la ficha los muestra. */
  readonly excluded: ReadonlyMap<string, MarketListing>;
  /** El estado de exclusión de cada aviso que tiene uno, excluido o no. */
  readonly exclusions: ReadonlyMap<string, ExclusionState>;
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
  const all = new Map(
    market.listings.map((listing) => [
      listingSlug(listing.source, listing.externalId),
      listing,
    ]),
  );
  const exclusions = new Map<string, ExclusionState>();
  for (const stored of market.exclusions) {
    const state = exclusionStateOf(stored.latest);
    if (state !== null)
      exclusions.set(
        listingSlug(stored.listing.source, stored.listing.externalId),
        state,
      );
  }
  // Un aviso excluido no es mercado: sale antes de deduplicar, así no forma
  // unidad, no entra al modelo ni es comparable de nadie.
  const byKey = new Map<string, MarketListing>();
  const excluded = new Map<string, MarketListing>();
  for (const [key, listing] of all) {
    if (exclusions.get(key)?.status === "excluded") excluded.set(key, listing);
    else byKey.set(key, listing);
  }
  const matches = findListingMatches([...byKey.values()].map(dedupListingOf));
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

  // El reloj del portal y la cobertura miden el barrido, no el mercado: los
  // excluidos también cuentan.
  const ages = listingAges({
    listings: [...all].map(([key, listing]) => ({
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
    excluded,
    exclusions,
    units,
    histories,
    staleness: stale,
    matches,
    coverageStart,
  };
}

/** Los avisos de la casa de un aviso. */
function membersOf(
  reading: Pick<ListingMarketReading, "units">,
  key: string,
): readonly string[] {
  const unit = reading.units.unitOf.get(key);
  return unit === undefined
    ? [key]
    : (reading.units.members.get(unit) ?? [key]);
}

/**
 * Los portales donde la casa sigue publicada (`F15-14`), el del aviso primero:
 * uno dado de baja no cuenta. `undefined` si es sólo el suyo, que su clave ya
 * dice (`shownPortals`).
 */
export function unitPortalsOf(
  reading: Pick<ListingMarketReading, "units" | "listings">,
  key: string,
): readonly RealEstatePortal[] | undefined {
  const own = portalOfKey(key);
  const portals = new Set<RealEstatePortal>();
  for (const member of [key, ...membersOf(reading, key)]) {
    const listing = reading.listings.get(member);
    if (listing?.revisions.at(-1)?.status === "active")
      portals.add(listing.source);
  }
  if (portals.size === 0 || (portals.size === 1 && portals.has(own!)))
    return undefined;
  return [...portals];
}

/** La foto de una casa (`F13-18`): la de su aviso o la de otro que la publica. */
export function unitPhotoOf(
  reading: Pick<ListingMarketReading, "units" | "listings">,
  key: string,
): string | null {
  for (const member of [key, ...membersOf(reading, key)]) {
    const url = reading.listings.get(member)?.coverPhotoUrl ?? null;
    if (url !== null) return url;
  }
  return null;
}

/**
 * La propuesta de «no es una venta» de una casa (`F13-26`): la de cualquiera
 * de sus avisos que la regla marcó y el owner no decidió. `null` sin ninguna.
 */
export function unitProposalOf(
  reading: Pick<ListingMarketReading, "units" | "exclusions">,
  key: string,
): ExclusionProposal | null {
  for (const member of membersOf(reading, key)) {
    const state = reading.exclusions.get(member);
    if (state?.status === "proposed") return state.proposal;
  }
  return null;
}

/**
 * Lo que dicen los vendedores de una casa (`listing-features-1.1.0`):
 * dueño directo, urgente, permuta. Etiquetas sin peso: no mueven ningún caso.
 */
export function unitSellerTagsOf(
  reading: Pick<ListingMarketReading, "units" | "listings">,
  key: string,
): readonly SellerTag[] {
  const tags = new Set<SellerTag>();
  for (const member of membersOf(reading, key))
    for (const tag of reading.listings.get(member)?.sellerTags ?? [])
      tags.add(tag);
  return [...tags].sort();
}

export async function loadListingMarket(
  store: Pick<ListingStore, "readMarket">,
  now: string,
): Promise<ListingMarketReading> {
  return readListingMarket(await store.readMarket(), now);
}
