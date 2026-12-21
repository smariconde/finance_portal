import {
  leanBestUse,
  leanStress,
  type LeanBestUse,
  type LeanStress,
} from "../domain/best-use";
import type { RealEstatePortal } from "../domain/listing-capture";
import type { ExclusionProposal } from "../domain/listing-exclusion";
import type { PriceCut } from "../domain/listing-price-history";
import type { ThesisRow, ThesisToday } from "../domain/thesis-today";
import {
  unitPhotoOf,
  unitPortalsOf,
  unitProposalOf,
  type ListingMarketReading,
} from "./listing-market";
import type { ThesisReading } from "./listing-theses";
import type { PortfolioView } from "./portfolio-view";
import type { RecentPriceCut } from "./recent-price-cuts";

/**
 * Lo que «Hoy» y la cartera muestran, publicado por la corrida de evaluación
 * (`F15-03`, tramo 2) en su propia columna: esas páginas leen unos KB en vez
 * del mercado entero. Las tesis van con su estrés sin los seis escenarios, que
 * sólo lee la ficha; las fotos, propuestas, direcciones y últimas bajas, sólo
 * de las casas que alguna de las dos páginas nombra.
 */
export type StoredThesisRow = Omit<ThesisRow, "stress" | "bestUse"> & {
  readonly stress: LeanStress;
  readonly bestUse: LeanBestUse;
};

export type StoredThesisToday = Omit<
  ThesisToday,
  "passes" | "almost" | "nearest"
> & {
  readonly passes: readonly StoredThesisRow[];
  readonly almost: readonly StoredThesisRow[];
  readonly nearest: readonly StoredThesisRow[];
};

export type StoredThesisReading = Omit<ThesisReading, "today"> & {
  readonly today: StoredThesisToday;
};

/** Lo que las tarjetas de «Hoy» toman de un aviso. */
export type TodayListing = {
  readonly address: string | null;
  readonly photoUrl: string | null;
  /** Dónde está publicada, sólo si no es únicamente en el portal de su clave. */
  readonly portals?: readonly RealEstatePortal[];
  readonly proposal: ExclusionProposal | null;
};

export type EvaluationToday = {
  readonly theses: readonly StoredThesisReading[];
  readonly portfolio: PortfolioView;
  readonly recentCuts: readonly RecentPriceCut[];
  /** Por clave de aviso. */
  readonly listings: Readonly<Record<string, TodayListing>>;
  /** La última baja de cada casa nombrada, por clave de unidad. */
  readonly cuts: Readonly<Record<string, PriceCut | null>>;
};

function storedRow(row: ThesisRow): StoredThesisRow {
  return {
    ...row,
    stress: leanStress(row.stress),
    bestUse: leanBestUse(row.bestUse),
  };
}

function storedReading(reading: ThesisReading): StoredThesisReading {
  return {
    ...reading,
    today: {
      ...reading.today,
      passes: reading.today.passes.map(storedRow),
      almost: reading.today.almost.map(storedRow),
      nearest: reading.today.nearest.map(storedRow),
    },
  };
}

export function evaluationTodayOf(input: {
  readonly market: ListingMarketReading;
  readonly theses: readonly ThesisReading[];
  readonly portfolio: PortfolioView;
  readonly recentCuts: readonly RecentPriceCut[];
}): EvaluationToday {
  const { market } = input;
  const listingKeys = new Set<string>();
  const unitKeys = new Set<string>();
  for (const { today, homes } of input.theses) {
    for (const row of [...today.passes, ...today.almost, ...today.nearest]) {
      listingKeys.add(row.key);
      unitKeys.add(row.unitKey);
    }
    for (const home of homes?.rows ?? []) listingKeys.add(home.key);
  }
  for (const row of input.recentCuts) listingKeys.add(row.key);

  const listings: Record<string, TodayListing> = {};
  for (const key of [...listingKeys].sort()) {
    const portals = unitPortalsOf(market, key);
    listings[key] = {
      address:
        market.listings.get(key)?.revisions.at(-1)?.facts.addressDeclared ??
        null,
      photoUrl: unitPhotoOf(market, key),
      proposal: unitProposalOf(market, key),
      ...(portals === undefined ? {} : { portals }),
    };
  }
  const cuts: Record<string, PriceCut | null> = {};
  for (const unitKey of [...unitKeys].sort())
    cuts[unitKey] = market.histories.get(unitKey)?.lastPriceCut ?? null;

  return {
    theses: input.theses.map(storedReading),
    portfolio: input.portfolio,
    recentCuts: input.recentCuts,
    listings,
    cuts,
  };
}

/** Lo que «Hoy» lee de un aviso que la corrida no nombró: nada. */
export const NO_TODAY_LISTING: TodayListing = {
  address: null,
  photoUrl: null,
  proposal: null,
};
