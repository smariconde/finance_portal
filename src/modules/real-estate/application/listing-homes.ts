import { scopeOf } from "../domain/deal-cases";
import type { DealParameters } from "../domain/deal-settings";
import { normalizeAddressText } from "../domain/georef-addresses";
import {
  homeCost,
  homeSearch,
  type HomeCandidate,
  type HomeSearch,
} from "../domain/home-search";
import { marketLandRatio } from "../domain/land-value-plausibility";
import {
  listingConfidence,
  surfacesCoherent,
} from "../domain/listing-confidence";
import { assessListing } from "../domain/listing-quality";
import { OPPORTUNITY_PARAMETERS } from "../domain/opportunity-ranking";
import { ownsWholeParcel, purchasedObjectOf } from "../domain/purchased-object";
import type { LocationReading } from "../domain/listing-location";
import {
  visitRemodelScope,
  type PortfolioEntry,
} from "../domain/listing-portfolio";
import {
  thesisMatches,
  type ThesisDefinition,
} from "../domain/real-estate-thesis";
import { iccInUsd, unitVisits } from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import type { ListingValuationReading, UsdArsRate } from "./listing-valuation";
import { ownerDecision } from "./owner-decision";

/**
 * Todas las casas en venta de una tesis de vivir (`F13-12`), armadas al leer
 * con lo guardado: también las que no tienen precio, superficie o banda. Un
 * rango de precio en la tesis deja afuera lo que no tiene precio en dólares.
 * No abre red ni escribe.
 */
export function readHomeSearch(input: {
  readonly thesis: ThesisDefinition;
  /** Los barrios que cubre, con los vecinos si los pide. */
  readonly barrios: ReadonlySet<string>;
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly parameters: DealParameters;
}): HomeSearch {
  const { thesis, market, valuation, locations } = input;
  const icc = iccInUsd(input.rates, input.parameters);
  const unpriced = thesis.priceMinUsd === null && thesis.priceMaxUsd === null;
  const homes: HomeCandidate[] = [];
  const landRatio = marketLandRatio(new Set(valuation.units.values()));

  for (const [unitKey, members] of market.units.members) {
    const unit = valuation.units.get(members[0]);
    // El aviso que pide el precio; sin valuación, el primero activo.
    const key =
      unit?.key ??
      members.find(
        (member) =>
          market.listings.get(member)!.revisions.at(-1)!.status === "active",
      );
    if (key === undefined) continue;
    const listing = market.listings.get(key)!;
    const latest = listing.revisions.at(-1)!;
    const { facts } = latest;
    if (facts.operation !== "sale") continue;

    const location = locations.get(key);
    // La misma casa en otro aviso también dice dónde está.
    const own = [key, ...members.filter((member) => member !== key)];
    const official = firstOf(
      own,
      (member) => locations.get(member)?.barrio?.barrioKey ?? null,
    );
    const declared = firstOf(own, (member) =>
      declaredBarrio(
        market.listings.get(member)!.revisions.at(-1)!.facts.neighborhood,
      ),
    );
    const barrio = official ?? declared;
    const history = market.histories.get(unitKey)!;
    const priceUsd = usdPrice(unit?.priceUsd, history.currentPrice);
    const matches = thesisMatches(thesis, input.barrios, {
      propertyType: facts.propertyType,
      barrio,
      // Sin rango, una casa sin precio también se lista.
      priceUsd: priceUsd ?? (unpriced ? 0 : null),
    });
    if (!matches || barrio === null) continue;

    const segment = valuation.segments.get(facts.propertyType);
    const reading =
      segment?.status === "published" ? segment.units.get(key) : undefined;
    const coveredAreaM2 =
      facts.coveredAreaM2 === null ? null : Number(facts.coveredAreaM2);
    const visitScope = visitRemodelScope(
      unitVisits(market, key, input.portfolio),
      facts.condition,
    );
    const { scope, basis } = scopeOf({
      condition: facts.condition,
      ...(visitScope === null ? {} : { visitScope }),
    });
    homes.push({
      key,
      unitKey,
      propertyType: facts.propertyType,
      barrio,
      barrioBasis: official === null ? "declared" : "official",
      address: facts.addressDeclared,
      priceUsd,
      coveredAreaM2,
      bedrooms: facts.bedrooms,
      band: reading?.bandTotal ?? null,
      percentile: reading?.percentile ?? null,
      cost: homeCost({
        priceUsd,
        coveredAreaM2,
        iccUsdPerM2: icc?.usdPerM2 ?? null,
        suggested: scope,
        scopeBasis: basis,
        conditionKnown: facts.condition !== "unknown",
        band: reading?.bandTotal ?? null,
        parameters: input.parameters,
      }),
      history,
      confidence: listingConfidence({
        precision: location?.precision ?? null,
        condition: facts.condition,
        detailSeen: latest.detailSeen,
        photoHashes: listing.photoDhashes.length,
        propertyType: facts.propertyType,
        coveredAreaM2: facts.coveredAreaM2,
        totalAreaM2: facts.totalAreaM2,
        landAreaM2: facts.landAreaM2,
      }),
      ...ownerDecision(market, members, input.portfolio),
      // La misma calidad que la lista (`listing-quality-1.0.0`, `F15-01`).
      quality: assessListing({
        farBelowBand:
          reading !== undefined &&
          priceUsd !== null &&
          priceUsd <
            reading.bandTotal.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction,
        percentile: reading?.percentile ?? null,
        detailSeen: latest.detailSeen,
        surfacesCoherent: surfacesCoherent(facts),
        wholeParcel: ownsWholeParcel(
          purchasedObjectOf({
            propertyType: facts.propertyType,
            location: location ?? null,
          }),
        ),
        unit: unit ?? null,
        landRatio,
      }).quality,
    });
  }
  return homeSearch({ homes, now: input.now });
}

/** El precio en dólares: el de la valuación, o el publicado si ya es en dólares. */
function usdPrice(
  valued: number | undefined,
  asked: { readonly amount: string; readonly currency: "USD" | "ARS" } | null,
): number | null {
  if (valued !== undefined) return Math.round(valued);
  return asked?.currency === "USD" ? Math.round(Number(asked.amount)) : null;
}

function firstOf(
  keys: readonly string[],
  read: (key: string) => string | null,
): string | null {
  for (const key of keys) {
    const value = read(key);
    if (value !== null) return value;
  }
  return null;
}

/** «B° Juniors» o «Barrio Juniors» → `juniors`, la clave de la capa municipal. */
function declaredBarrio(text: string | null): string | null {
  if (text === null) return null;
  const key = normalizeAddressText(text).replace(/^(barrio|bo|b) /u, "");
  return key === "" ? null : key;
}
