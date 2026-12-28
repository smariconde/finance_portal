import type { PropertyType } from "../domain/listing-capture";
import type { PriceCut } from "../domain/listing-price-history";
import { OPPORTUNITY_PARAMETERS } from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import { segmentOf, type ListingValuationReading } from "./listing-valuation";

/**
 * Las casas en venta que bajaron en los últimos días (`F13-31`), de la baja
 * más grande a la más chica: la primera cosa para mirar en «Hoy», haya o no
 * una tesis que las alcance. Un precio a menos de la mitad del p25 queda
 * afuera, como en la lista: una baja del 90 % suele ser un error del aviso.
 */
export const RECENT_CUT_DAYS = 7;

const DAY_MS = 86_400_000;

export type RecentPriceCut = {
  /** El aviso que pide el precio más bajo. */
  readonly key: string;
  readonly unitKey: string;
  readonly propertyType: PropertyType;
  readonly cut: PriceCut;
};

export function readRecentPriceCuts(input: {
  readonly market: Pick<ListingMarketReading, "units" | "histories">;
  readonly valuation: Pick<
    ListingValuationReading,
    "units" | "segments" | "lotSegments" | "excludedUnits"
  >;
  readonly now: string;
}): RecentPriceCut[] {
  const { market, valuation } = input;
  const since = Date.parse(input.now) - RECENT_CUT_DAYS * DAY_MS;
  const cuts: RecentPriceCut[] = [];
  for (const [unitKey, members] of market.units.members) {
    const { lastPriceCut: cut, propertyType } = market.histories.get(unitKey)!;
    if (cut === null || Date.parse(cut.at) < since) continue;
    const excluded = valuation.excludedUnits.get(unitKey);
    if (excluded === "not_for_sale" || excluded === "not_active") continue;
    const unit = valuation.units.get(members[0]);
    const segment =
      unit === undefined
        ? undefined
        : segmentOf(valuation, unit.propertyType, unit);
    const band =
      unit !== undefined && segment?.status === "published"
        ? segment.units.get(unit.key)?.bandTotal
        : undefined;
    if (
      unit !== undefined &&
      band !== undefined &&
      unit.priceUsd < band.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction
    )
      continue;
    cuts.push({ key: unit?.key ?? members[0], unitKey, propertyType, cut });
  }
  return cuts.sort(
    (a, b) =>
      Number(b.cut.fraction) - Number(a.cut.fraction) ||
      (a.unitKey < b.unitKey ? -1 : 1),
  );
}
