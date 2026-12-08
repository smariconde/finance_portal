import type { RealEstatePortal } from "../domain/listing-capture";
import type { PortfolioEntry } from "../domain/listing-portfolio";
import type { OpportunityReading } from "../domain/opportunity-ranking";
import {
  sweepDirectives,
  type DirectiveListing,
  type SweepDirectives,
} from "../domain/sweep-directives";
import type { ListingMarketReading } from "./listing-market";
import type { ThesisReading } from "./listing-theses";

/**
 * Las fichas que el portal le pide al barrido (`F13-16`), armadas con lo que
 * ya lee `/inmuebles`: el mercado, el ranking y la cartera. No abre red ni
 * escribe.
 */
export function readSweepDirectives(input: {
  readonly source: RealEstatePortal;
  readonly market: ListingMarketReading;
  readonly opportunities: OpportunityReading;
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  /** Lo que «Hoy» manda a verificar (`F13-17`), tesis por tesis. */
  readonly theses?: readonly ThesisReading[];
}): SweepDirectives {
  const listings = new Map<string, DirectiveListing>();
  for (const [key, listing] of input.market.listings) {
    const latest = listing.revisions.at(-1);
    if (latest === undefined) continue;
    listings.set(key, {
      source: listing.source,
      canonicalUrl: listing.canonicalUrl,
      latest,
    });
  }
  return sweepDirectives({
    source: input.source,
    listings,
    portfolio: input.portfolio,
    verify: (input.theses ?? []).flatMap(
      // Una tesis de vivir pide la ficha de todas sus casas (`F13-12`).
      (reading) => reading.homes?.verify ?? reading.today.verify,
    ),
    rankedUnits: input.opportunities.ranked.map(
      (item) => input.market.units.members.get(item.unitKey) ?? [item.key],
    ),
  });
}
