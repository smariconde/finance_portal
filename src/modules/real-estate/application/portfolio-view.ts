import type {
  ListingCurrency,
  PropertyType,
  RealEstatePortal,
} from "../domain/listing-capture";
import type { LocationReading } from "../domain/listing-location";
import {
  foldPortfolio,
  type PortfolioEntry,
  type PortfolioStage,
  type VisitScope,
} from "../domain/listing-portfolio";
import { unitRemodelScope, unitVisits } from "./listing-deals";
import { unitPortalsOf, type ListingMarketReading } from "./listing-market";
import { segmentOf, type ListingValuationReading } from "./listing-valuation";

/**
 * La cartera del owner como tabla (`portfolio-view-1.0.0`, `F13-10`): una
 * fila por aviso que el owner sigue, armada al leer con lo guardado. Las
 * alertas son hechos con su cifra —el precio movido desde que lo sigue, una
 * baja confirmada por la ficha, una republicación, no visto desde— y nunca
 * un consejo. No abre red ni escribe.
 */
export const PORTFOLIO_VIEW_VERSION = "portfolio-view-1.0.0";

/** El orden de lectura: lo que está en juego primero. */
const STAGE_ORDER: Readonly<Record<PortfolioStage, number>> = {
  negotiating: 0,
  visited: 1,
  following: 2,
  purchased: 3,
  discarded: 4,
};

export type PortfolioAlert =
  /** El aviso se dio de baja con la ficha visitada o un 404 (`F13-05`). */
  | { readonly kind: "removed"; readonly at: string }
  /** El precio cambió desde que el owner lo sigue, en la misma moneda. */
  | {
      readonly kind: "price_moved";
      readonly from: string;
      readonly to: string;
      readonly currency: ListingCurrency;
      readonly fraction: number;
    }
  | { readonly kind: "relisted"; readonly count: number }
  | { readonly kind: "not_seen"; readonly since: string };

export type PortfolioRow = {
  readonly key: string;
  readonly address: string | null;
  /** Dónde está publicada, sólo si no es únicamente en el portal de su clave. */
  readonly portals?: readonly RealEstatePortal[];
  readonly propertyType: PropertyType;
  readonly barrio: string | null;
  readonly stage: PortfolioStage;
  readonly stageBasis: "chosen" | "visit";
  readonly stageSince: string | null;
  readonly active: boolean;
  readonly price: {
    readonly amount: string;
    readonly currency: ListingCurrency;
  } | null;
  /** El percentil del precio en su banda (`avm-comparable`), o `null` sin banda. */
  readonly percentile: number | null;
  readonly lastVisit: {
    readonly on: string;
    readonly count: number;
  } | null;
  readonly scope: VisitScope | null;
  readonly alerts: readonly PortfolioAlert[];
};

export type PortfolioView = {
  readonly version: typeof PORTFOLIO_VIEW_VERSION;
  readonly rows: readonly PortfolioRow[];
  /** Cuántas filas hay por etapa. */
  readonly counts: Readonly<Record<PortfolioStage, number>>;
};

export function readPortfolioView(input: {
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading | null;
  readonly locations: ReadonlyMap<string, LocationReading>;
}): PortfolioView {
  const { market, valuation } = input;
  const rows: PortfolioRow[] = [];
  const counts: Record<PortfolioStage, number> = {
    following: 0,
    visited: 0,
    negotiating: 0,
    purchased: 0,
    discarded: 0,
  };

  for (const [key, entries] of input.portfolio) {
    const state = foldPortfolio(entries);
    const listing = market.listings.get(key);
    if (state.stage === null || listing === undefined) continue;
    const latest = listing.revisions.at(-1)!;
    const facts = latest.facts;
    const unitId = market.units.unitOf.get(key);
    const history =
      unitId === undefined ? undefined : market.histories.get(unitId);

    const alerts: PortfolioAlert[] = [];
    if (latest.status === "removed")
      alerts.push({ kind: "removed", at: latest.observedAt });

    // El precio publicado al momento de seguirlo: la última revisión antes.
    if (state.stageSince !== null && facts.priceAmount !== null) {
      const atStage = [...listing.revisions]
        .reverse()
        .find((revision) => revision.observedAt <= state.stageSince!);
      const from = atStage?.facts;
      if (
        from !== undefined &&
        from.priceAmount !== null &&
        from.priceCurrency === facts.priceCurrency &&
        from.priceAmount !== facts.priceAmount
      )
        alerts.push({
          kind: "price_moved",
          from: from.priceAmount,
          to: facts.priceAmount,
          currency: facts.priceCurrency!,
          fraction: Number(facts.priceAmount) / Number(from.priceAmount) - 1,
        });
    }
    if (history !== undefined && history.relistCount > 0)
      alerts.push({ kind: "relisted", count: history.relistCount });
    if (
      latest.status === "active" &&
      history !== undefined &&
      history.notSeenSince !== null
    )
      alerts.push({ kind: "not_seen", since: history.notSeenSince });

    const unit = valuation?.units.get(key);
    const segment =
      valuation == null
        ? undefined
        : segmentOf(valuation, facts.propertyType, unit);
    const percentile =
      unit !== undefined && segment?.status === "published"
        ? (segment.units.get(unit.key)?.percentile ?? null)
        : null;

    const visits = unitVisits(market, key, input.portfolio);
    const portals = unitPortalsOf(market, key);
    rows.push({
      key,
      address: facts.addressDeclared,
      ...(portals === undefined ? {} : { portals }),
      propertyType: facts.propertyType,
      barrio:
        input.locations.get(key)?.barrio?.name ?? facts.neighborhood ?? null,
      stage: state.stage,
      stageBasis: state.stageBasis!,
      stageSince: state.stageSince,
      active: latest.status === "active",
      price:
        facts.priceAmount === null || facts.priceCurrency === null
          ? null
          : { amount: facts.priceAmount, currency: facts.priceCurrency },
      percentile,
      lastVisit:
        visits.length === 0
          ? null
          : { on: visits[0].visitedOn, count: visits.length },
      scope: unitRemodelScope(market, key, input.portfolio, facts.condition),
      alerts,
    });
    counts[state.stage] += 1;
  }

  rows.sort((a, b) =>
    a.stage === b.stage
      ? (b.stageSince ?? "").localeCompare(a.stageSince ?? "")
      : STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage],
  );
  return { version: PORTFOLIO_VIEW_VERSION, rows, counts };
}
