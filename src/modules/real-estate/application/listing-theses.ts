import type { BarrioNeighbors } from "../domain/avm-comparable";
import { DEAL_KINDS, type DealKind } from "../domain/deals-summary";
import { dealStress } from "../domain/deal-stress";
import { listingConfidence } from "../domain/listing-confidence";
import type { LocationReading } from "../domain/listing-location";
import {
  foldPortfolio,
  type PortfolioEntry,
  type PortfolioStage,
} from "../domain/listing-portfolio";
import {
  thesisBarrios,
  thesisMatches,
  type Thesis,
} from "../domain/real-estate-thesis";
import {
  discardReturn,
  thesisToday,
  type DiscardMark,
  type ThesisToday,
  type ThesisUnit,
} from "../domain/thesis-today";
import { lotIncidences, readListingDeals } from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import type { ListingValuationReading, UsdArsRate } from "./listing-valuation";

/**
 * Las tesis del owner leídas contra el mercado de hoy (`F13-17`): por cada
 * tesis activa, sus unidades con el caso de la tesis, su estrés, la
 * confianza del dato y lo que el owner ya decidió. Todo al leer, sobre lo
 * guardado; no abre red ni escribe.
 */
export type ThesisReading = {
  readonly thesis: Thesis;
  /** Los barrios que cubre, con los vecinos si los pide. */
  readonly barrios: readonly string[];
  readonly today: ThesisToday;
};

const STAGE_PRIORITY: Readonly<
  Record<Exclude<PortfolioStage, "discarded">, number>
> = { negotiating: 0, visited: 1, following: 2, purchased: 3 };

export function readThesesToday(input: {
  readonly theses: readonly Thesis[];
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
  readonly neighbors: BarrioNeighbors;
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly landValues?: ReadonlyMap<string, number>;
}): ThesisReading[] {
  const active = input.theses.filter((thesis) => !thesis.archived);
  if (active.length === 0) return [];
  const scopes = active.map((thesis) => thesisBarrios(thesis, input.neighbors));
  const unitsOf = active.map((): ThesisUnit[] => []);
  // La incidencia de los lotes se calcula una vez para todo el mercado.
  let incidences: ReturnType<typeof lotIncidences> | undefined;

  for (const [unitKey, members] of input.market.units.members) {
    const excluded = input.valuation.excludedUnits.get(unitKey);
    if (excluded !== undefined) continue;
    const unit = input.valuation.units.get(members[0]);
    if (unit === undefined) continue;
    const priceUsd = Math.round(unit.priceUsd);
    const matching = active
      .map((thesis, index) =>
        thesisMatches(thesis, scopes[index], {
          propertyType: unit.propertyType,
          barrio: unit.barrio,
          priceUsd,
        })
          ? index
          : -1,
      )
      .filter((index) => index >= 0);
    if (matching.length === 0) continue;

    incidences ??= lotIncidences(input);
    const key = unit.key;
    const deals = readListingDeals({ ...input, listingKey: key, incidences });
    if (deals === null) continue;
    const listing = input.market.listings.get(key)!;
    const latest = listing.revisions.at(-1)!;
    const facts = latest.facts;
    const segment = input.valuation.segments.get(unit.propertyType);
    const reading =
      segment?.status === "published" ? segment.units.get(key) : undefined;
    const history = input.market.histories.get(unitKey);
    const base = {
      key,
      unitKey,
      members,
      propertyType: unit.propertyType,
      barrio: unit.barrio,
      address: facts.addressDeclared,
      priceUsd,
      percentile: reading?.percentile ?? null,
      daysListed: history?.daysListed ?? 0,
      daysListedAtMost: history?.daysListedAtMost ?? null,
      confidence: listingConfidence({
        precision: input.locations.get(key)?.precision ?? null,
        condition: facts.condition,
        detailSeen: latest.detailSeen,
        photoHashes: listing.photoDhashes.length,
        propertyType: facts.propertyType,
        coveredAreaM2: facts.coveredAreaM2,
        totalAreaM2: facts.totalAreaM2,
        landAreaM2: facts.landAreaM2,
      }),
      ...ownerDecision(input.market, members, input.portfolio),
    };
    const finished =
      reading === undefined
        ? null
        : {
            p25: reading.bandTotal.p25,
            p50: reading.bandTotal.p50,
            p75: reading.bandTotal.p75,
          };
    const stressOf = new Map(
      DEAL_KINDS.map((kind: DealKind) => [
        kind,
        dealStress({
          kind,
          context: deals.context,
          result:
            kind === "livein"
              ? deals.liveIn
              : kind === "flip"
                ? deals.flip
                : deals.develop,
          finished,
        }),
      ]),
    );
    for (const index of matching)
      unitsOf[index].push({
        ...base,
        stress: stressOf.get(active[index].dealKind)!,
      });
  }

  return active.map((thesis, index) => ({
    thesis,
    barrios: [...scopes[index]].sort(),
    today: thesisToday({ thesis, units: unitsOf[index] }),
  }));
}

/**
 * Lo que el owner decidió sobre la casa: la etapa de cualquier aviso de la
 * unidad, y si alguno está descartado, si su precio bajó desde entonces. Una
 * etapa viva (seguir, visitar, negociar, comprada) pesa más que un descarte.
 */
function ownerDecision(
  market: ListingMarketReading,
  members: readonly string[],
  portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>,
): {
  readonly stage: ThesisUnit["stage"];
  readonly discard: DiscardMark | null;
} {
  let stage: ThesisUnit["stage"] = null;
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
