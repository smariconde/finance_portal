import type { BarrioNeighbors } from "../domain/avm-comparable";
import type { BestUse } from "../domain/best-use";
import { marketLandRatio } from "../domain/land-value-plausibility";
import { locationTierCuts } from "../domain/location-tier";
import {
  rankOpportunities,
  type CandidateSignals,
  type OpportunityCandidate,
  type OpportunityReading,
} from "../domain/opportunity-ranking";
import type { UnitDealReading } from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import { segmentOf, type ListingValuationReading } from "./listing-valuation";

/**
 * Las oportunidades del mercado guardado (`F13-11`): una candidata por unidad
 * activa en venta, con su historial (`listing-price-history-1.1.0`), su
 * estancamiento y su lugar en la banda (`listing-valuation-1.0.0`). Lo que no
 * está en venta o ya no está activo no es una oportunidad: se cuenta en
 * `valuation.excluded`, no se lista. No abre red ni escribe.
 *
 * Con `bestUses` (`readBestUses`, `F13-20`) cada unidad lleva su mejor uso y
 * la lista se ordena por su margen (`opportunity-ranking-1.4.0`). Con
 * `signals` (`readUnitDeals`, `F15-01`) cada una dice si se puede creer, y con
 * `landValues` se mide la relación mercado/VUT de los terrenos y los terciles
 * de ubicación.
 */
export function readListingOpportunities(input: {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly now: string;
  readonly baseline: string | null;
  readonly neighbors?: BarrioNeighbors;
  readonly bestUses?: ReadonlyMap<string, BestUse>;
  readonly signals?: ReadonlyMap<string, CandidateSignals>;
  /** Mejor uso y señales juntos (`readUnitDeals`); gana sobre los dos de arriba. */
  readonly unitDeals?: ReadonlyMap<string, UnitDealReading>;
  /** El valor de la tierra de cada punto guardado (`land-value-index-1.0.0`). */
  readonly landValues?: ReadonlyMap<string, number>;
}): OpportunityReading {
  const { market, valuation } = input;
  const candidates: OpportunityCandidate[] = [];
  for (const [unitKey, members] of market.units.members) {
    const history = market.histories.get(unitKey)!;
    const staleness = market.staleness.get(unitKey)!;
    const dealt = input.unitDeals?.get(unitKey);
    const bestUse = dealt?.bestUse ?? input.bestUses?.get(unitKey);
    const signals = dealt?.signals ?? input.signals?.get(unitKey);
    const excluded = valuation.excludedUnits.get(unitKey);
    if (excluded === "not_for_sale" || excluded === "not_active") continue;
    if (excluded !== undefined) {
      candidates.push({
        key: members[0],
        unitKey,
        history,
        staleness,
        bestUse,
        signals,
        valuation: {
          status: "excluded",
          reason: excluded,
          unsized: valuation.unsized.get(unitKey),
        },
      });
      continue;
    }
    const unit = valuation.units.get(members[0]);
    if (unit === undefined) continue;
    const segment = segmentOf(valuation, unit.propertyType, unit);
    const reading =
      segment?.status === "published" ? segment.units.get(unit.key) : undefined;
    candidates.push({
      key: unit.key,
      unitKey,
      history,
      staleness,
      bestUse,
      signals,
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
    landRatio: marketLandRatio(new Set(valuation.units.values())),
    tierCuts: locationTierCuts(input.landValues?.values() ?? []),
  });
}
