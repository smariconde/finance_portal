import {
  foldPortfolio,
  type PortfolioEntry,
  type PortfolioStage,
} from "../domain/listing-portfolio";
import { discardReturn, type DiscardMark } from "../domain/thesis-today";
import type { ListingMarketReading } from "./listing-market";

const STAGE_PRIORITY: Readonly<
  Record<Exclude<PortfolioStage, "discarded">, number>
> = { negotiating: 0, visited: 1, following: 2, purchased: 3 };

/**
 * Lo que el owner decidió sobre la casa: la etapa de cualquier aviso de la
 * unidad, y si alguno está descartado, si su precio bajó desde entonces. Una
 * etapa viva (seguir, visitar, negociar, comprada) pesa más que un descarte.
 */
export function ownerDecision(
  market: ListingMarketReading,
  members: readonly string[],
  portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>,
): {
  readonly stage: Exclude<PortfolioStage, "discarded"> | null;
  readonly discard: DiscardMark | null;
} {
  let stage: Exclude<PortfolioStage, "discarded"> | null = null;
  let discard: DiscardMark | null = null;
  for (const member of members) {
    const entries = portfolio.get(member);
    if (entries === undefined) continue;
    const state = foldPortfolio(entries);
    if (state.stage === null) continue;
    if (state.stage !== "discarded") {
      if (stage === null || STAGE_PRIORITY[state.stage] < STAGE_PRIORITY[stage])
        stage = state.stage;
      continue;
    }
    const listing = market.listings.get(member);
    if (listing === undefined || state.stageSince === null) continue;
    const at = state.stageSince;
    // El precio del descarte: la última revisión observada hasta ese momento.
    const then = [...listing.revisions]
      .reverse()
      .find((revision) => revision.observedAt <= at)?.facts;
    const now = listing.revisions.at(-1)!.facts;
    const back = discardReturn({
      atDiscard:
        then?.priceAmount != null && then.priceCurrency !== null
          ? { amount: then.priceAmount, currency: then.priceCurrency }
          : null,
      now:
        now.priceAmount !== null && now.priceCurrency !== null
          ? { amount: now.priceAmount, currency: now.priceCurrency }
          : null,
    });
    // Basta un aviso que no volvió para que la casa siga descartada.
    if (discard === null || !back.returned)
      discard = { reason: state.discardReason, at, ...back };
  }
  return { stage, discard: stage === null ? discard : null };
}
