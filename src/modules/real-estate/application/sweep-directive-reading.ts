import type { RealEstatePortal } from "../domain/listing-capture";
import type { PortfolioEntry } from "../domain/listing-portfolio";
import { bestUseVerdict, isCandidate } from "../domain/best-use-verdict";
import { needsReview, resolvableBySweep } from "../domain/listing-quality";
import { comparePendingDetails } from "../domain/pending-details";
import {
  sortOpportunities,
  type OpportunityReading,
  type RankedOpportunity,
} from "../domain/opportunity-ranking";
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
  const membersOf = (item: Pick<RankedOpportunity, "key" | "unitKey">) =>
    input.market.units.members.get(item.unitKey) ?? [item.key];
  const ranked = bothReadings(input.opportunities).filter(
    (item) => !needsReview(item.quality),
  );
  const isDeciding = (item: RankedOpportunity) =>
    isCandidate(bestUseVerdict(item.bestUse)) ||
    item.bestUse?.rent?.stress.passes === true;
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
    // «Revisar» no es candidato (`F15-01`): sólo vuelve lo que la ficha resuelve.
    resolve: input.opportunities.ranked
      .filter(
        (item) =>
          resolvableBySweep(item.quality) &&
          isCandidate(bestUseVerdict(item.bestUse)),
      )
      .map(membersOf),
    // Lo que pasa o se negocia, después lo que ni se pudo valuar porque le
    // falta la ficha (`F15-22`) y recién al final lo que ya se sabe que no.
    rankedUnits: [
      ...ranked.filter(isDeciding),
      ...input.opportunities.unranked
        .flatMap(({ key, unitKey, pendingDetail }) =>
          pendingDetail === undefined ? [] : [{ key, unitKey, pendingDetail }],
        )
        .sort(comparePendingDetails),
      ...ranked.filter((item) => !isDeciding(item)),
    ].map(membersOf),
  });
}

/**
 * Las dos lecturas de la lista, una casa de cada una por vez: los negocios por
 * su margen y lo que pasa alquilado por lo que rinde (`F13-32`).
 */
function bothReadings({
  ranked,
}: OpportunityReading): readonly RankedOpportunity[] {
  const rented = sortOpportunities(
    ranked.filter((item) => item.bestUse?.rent?.stress.passes === true),
    { key: "renta", direction: "desc" },
  );
  return ranked.flatMap((item, index) =>
    index < rented.length ? [item, rented[index]] : [item],
  );
}
