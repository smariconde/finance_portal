import type { BarrioNeighbors } from "../domain/avm-comparable";
import type { HomeSearch } from "../domain/home-search";
import type { DealParameters } from "../domain/deal-settings";
import type { DealStress } from "../domain/deal-stress";
import {
  marketLandRatio,
  type MarketLandRatio,
} from "../domain/land-value-plausibility";
import { listingConfidence } from "../domain/listing-confidence";
import type { LocationReading } from "../domain/listing-location";
import type { PortfolioEntry } from "../domain/listing-portfolio";
import {
  thesisBarrios,
  thesisMatches,
  type Thesis,
} from "../domain/real-estate-thesis";
import {
  thesisToday,
  type ThesisToday,
  type ThesisUnit,
} from "../domain/thesis-today";
import type { ApartmentCells } from "./apartment-buildings";
import {
  bestUseOfDeals,
  lotIncidences,
  readListingDeals,
} from "./listing-deals";
import { readHomeSearch } from "./listing-homes";
import type { ListingMarketReading } from "./listing-market";
import {
  segmentOf,
  type ListingValuationReading,
  type UsdArsRate,
} from "./listing-valuation";
import { ownerDecision } from "./owner-decision";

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
  /**
   * Todas las casas de una tesis de vivir (`home-search-1.0.0`, `F13-12`);
   * `null` en las que buscan un negocio.
   */
  readonly homes: HomeSearch | null;
};

export function readThesesToday(input: {
  readonly theses: readonly Thesis[];
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
  readonly neighbors: BarrioNeighbors;
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly parameters: DealParameters;
  readonly landValues?: ReadonlyMap<string, number>;
  readonly apartments?: ApartmentCells | null;
}): ThesisReading[] {
  const active = input.theses.filter((thesis) => !thesis.archived);
  if (active.length === 0) return [];
  const scopes = active.map((thesis) => thesisBarrios(thesis, input.neighbors));
  const unitsOf = active.map((): ThesisUnit[] => []);
  // La incidencia de los lotes se calcula una vez para todo el mercado.
  let incidences: ReturnType<typeof lotIncidences> | undefined;
  let landRatio: MarketLandRatio | undefined;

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
    landRatio ??= marketLandRatio(new Set(input.valuation.units.values()));
    const key = unit.key;
    const deals = readListingDeals({
      ...input,
      listingKey: key,
      incidences,
      landRatio,
    });
    if (deals === null) continue;
    const listing = input.market.listings.get(key)!;
    const latest = listing.revisions.at(-1)!;
    const facts = latest.facts;
    const segment = segmentOf(input.valuation, unit.propertyType, unit);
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
      ...(unit.areaEstimate === undefined
        ? {}
        : { areaEstimate: unit.areaEstimate }),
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
      quality: deals.quality,
      title: deals.title,
    };
    const { stresses } = deals;
    const best = bestUseOfDeals(deals);
    // «El mejor uso» toma el estrés del negocio que más deja (`F13-20`).
    const bestStress: DealStress = best.best?.stress ?? {
      status: "unavailable",
      reason: "case_unavailable",
    };
    for (const index of matching)
      unitsOf[index].push({
        ...base,
        bestUse: best,
        stress:
          active[index].dealKind === "best_use"
            ? bestStress
            : stresses[active[index].dealKind],
      });
  }

  return active.map((thesis, index) => ({
    thesis,
    barrios: [...scopes[index]].sort(),
    today: thesisToday({ thesis, units: unitsOf[index] }),
    homes:
      thesis.dealKind === "livein"
        ? readHomeSearch({ ...input, thesis, barrios: scopes[index] })
        : null,
  }));
}
