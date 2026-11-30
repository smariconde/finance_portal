import type { BarrioNeighbors } from "../domain/avm-comparable";
import {
  rankOpportunities,
  type OpportunityCandidate,
  type OpportunityReading,
} from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import type { ListingValuationReading } from "./listing-valuation";

/**
 * Las oportunidades del mercado guardado (`F13-11`): una candidata por unidad
 * activa en venta, con su historial (`listing-price-history-1.1.0`), su
 * estancamiento y su lugar en la banda (`listing-valuation-1.0.0`). Lo que no
 * está en venta o ya no está activo no es una oportunidad: se cuenta en
 * `valuation.excluded`, no se lista. No abre red ni escribe.
 */
export function readListingOpportunities(input: {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly now: string;
  readonly baseline: string | null;
  readonly neighbors?: BarrioNeighbors;
}): OpportunityReading {
  const { market, valuation } = input;
  const candidates: OpportunityCandidate[] = [];
  for (const [unitKey, members] of market.units.members) {
    const history = market.histories.get(unitKey)!;
    const staleness = market.staleness.get(unitKey)!;
    const excluded = valuation.excludedUnits.get(unitKey);
    if (excluded === "not_for_sale" || excluded === "not_active") continue;
    if (excluded !== undefined) {
      candidates.push({
        key: members[0],
        unitKey,
        history,
        staleness,
        valuation: { status: "excluded", reason: excluded },
      });
      continue;
    }
    const unit = valuation.units.get(members[0]);
    if (unit === undefined) continue;
    const segment = valuation.segments.get(unit.propertyType);
    const reading =
      segment?.status === "published" ? segment.units.get(unit.key) : undefined;
    candidates.push({
      key: unit.key,
      unitKey,
      history,
      staleness,
      valuation:
        reading !== undefined
          ? { status: "ranked", unit, reading }
          : {
              status: "band_unavailable",
              unit,
              missingUnits:
                segment?.status === "comparable_band_unavailable"
                  ? segment.missing
                  : 0,
            },
    });
  }
  return rankOpportunities({
    candidates,
    now: input.now,
    baseline: input.baseline,
    neighbors: input.neighbors,
  });
}
