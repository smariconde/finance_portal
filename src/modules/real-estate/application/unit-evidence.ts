import type {
  AvmBand,
  AvmSegment,
  AvmUnit,
  BarrioNeighbors,
  Comparable,
} from "../domain/avm-comparable";
import { dealLedgers, type DealLedger } from "../domain/deal-ledger";
import type { DealContext } from "../domain/deal-cases";
import type {
  ListingCurrency,
  RealEstatePortal,
} from "../domain/listing-capture";
import type { LocationReading, ParcelStatus } from "../domain/listing-location";
import type { ListingStatus } from "../domain/listing-revisions";
import { priceHistory } from "../domain/listing-view";
import { similarRentals, type ListingDeals } from "./listing-deals";
import type { ListingMarketReading } from "./listing-market";
import type { RentalKind } from "../domain/rental-terms";
import {
  comparablesOf,
  rateOn,
  segmentOf,
  type ListingValuationReading,
  type RentalExclusion,
  type UsdArsRate,
} from "./listing-valuation";

/**
 * Lo que hace falta para rehacer las cuentas de una casa sin el modelo a mano
 * (`unit-evidence-1.0.0`, `F15-15`): sus avisos con enlace, precio e historial;
 * cómo se ubicó; con qué muestra se armaron sus bandas de venta y de alquiler;
 * el dólar de cada conversión; el desglose de cada negocio; y qué comparables
 * hay cerca. La corrida de evaluación la publica por casa y en una columna
 * aparte, así ni la lista ni el mapa la bajan: sólo quien audita esa casa.
 *
 * Todo sale de las mismas lecturas que la ficha. No guarda la descripción ni la
 * galería, que el portal no conserva: para eso va el enlace.
 *
 * `1.1.0` (`F15-16`): el modelo de alquiler dice cuántos quedaron afuera y por
 * qué, y cada alquiler, cómo se alquila.
 */
export const UNIT_EVIDENCE_VERSION = "unit-evidence-1.1.0";

export type EvidencePrice = {
  readonly amount: string;
  readonly currency: ListingCurrency;
};

export type EvidenceListing = {
  readonly key: string;
  readonly portal: RealEstatePortal;
  readonly url: string;
  readonly status: ListingStatus;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  readonly price: EvidencePrice | null;
  readonly expenses: EvidencePrice | null;
  /** Los cambios de precio, del más nuevo al primero. */
  readonly prices: readonly {
    readonly on: string;
    readonly price: EvidencePrice | null;
    readonly status: ListingStatus;
  }[];
};

/** La muestra y el error de un segmento del modelo de valor. */
export type EvidenceModel =
  | {
      readonly status: "published";
      readonly version: string;
      /** Avisos con que se ajustó. */
      readonly n: number;
      readonly window: { readonly from: string; readonly to: string };
      readonly surfaceBasis: string;
      /** Se aprendió por m² de lote; los cubiertos son estimados. */
      readonly valuedBy?: "lot";
      readonly barrioPrior: "city" | "neighbors";
      readonly barrioShrinkK: number;
      readonly medianAbsError: number;
      readonly coverage: number;
      readonly miscalibrated: boolean;
    }
  | {
      readonly status: "unavailable";
      readonly version: string;
      readonly n: number;
      readonly missing: number;
    };

export type UnitEvidence = {
  readonly version: typeof UNIT_EVIDENCE_VERSION;
  readonly listings: readonly EvidenceListing[];
  /** Avisos que podrían ser la misma casa y nadie confirmó. */
  readonly possibleDuplicates: readonly string[];
  readonly location: {
    readonly address: string | null;
    readonly neighborhoodDeclared: string | null;
    readonly precision: LocationReading["precision"] | null;
    /** De dónde sale el barrio: del punto o del texto del aviso. */
    readonly barrioBasis: "point" | "declared" | null;
    readonly parcelStatus: ParcelStatus | null;
    readonly zoning: {
      readonly confidence: string;
      readonly pattern: string | null;
    } | null;
  };
  readonly fx: {
    /** El dólar con que se leyó un precio en pesos; `null` si pide dólares. */
    readonly price: UsdArsRate | null;
    /** El costo de obra: su mes y el dólar con que se convirtió. */
    readonly works: DealContext["icc"];
  };
  readonly saleModel: EvidenceModel | null;
  readonly rentModel:
    | (EvidenceModel & {
        /** La banda del alquiler mensual de una casa así, en dólares. */
        readonly monthlyUsd: AvmBand | null;
        /** Alquileres parecidos en el barrio y los que lo tocan. */
        readonly peers: number | null;
        /** Los alquileres publicados que el modelo no usa, por motivo. */
        readonly leftOut: Readonly<
          Record<"furnished" | RentalExclusion, number>
        >;
      })
    | null;
  readonly deals: readonly DealLedger[];
  readonly comparables: {
    /** Su barrio y los que lo tocan. */
    readonly zone: readonly string[];
    readonly direct: readonly Pick<
      Comparable,
      "key" | "distanceM" | "differences"
    >[];
    /** Los alquileres detrás del respaldo local. */
    readonly rentals: readonly string[];
  };
};

/** Un alquiler de la muestra, para la lista de comparables. */
export type EvidenceRental = {
  readonly key: string;
  readonly url: string;
  readonly address: string | null;
  readonly propertyType: AvmUnit["propertyType"];
  readonly barrio: string | null;
  readonly barrioName: string | null;
  readonly monthlyUsd: number;
  readonly areaM2: number;
  readonly rooms: number | null;
  readonly bedrooms: number | null;
  readonly condition: AvmUnit["condition"];
  /** Cómo se alquila (`rental-terms-1.0.0`); lo amoblado no es de la muestra. */
  readonly kind: RentalKind;
};

export type EvidenceInput = {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly neighbors?: BarrioNeighbors;
};

function modelOf(segment: AvmSegment): EvidenceModel {
  if (segment.status !== "published")
    return {
      status: "unavailable",
      version: segment.version,
      n: segment.n,
      missing: segment.missing,
    };
  return {
    status: "published",
    version: segment.version,
    n: segment.n,
    window: segment.window,
    surfaceBasis: segment.surfaceBasis,
    ...(segment.valuedBy === undefined ? {} : { valuedBy: segment.valuedBy }),
    barrioPrior: segment.barrioPrior,
    barrioShrinkK: segment.barrioShrinkK,
    medianAbsError: segment.validation.medianAbsError,
    coverage: segment.validation.coverage,
    miscalibrated: segment.validation.miscalibrated,
  };
}

const priceOf = (
  amount: string | null,
  currency: ListingCurrency | null,
): EvidencePrice | null =>
  amount === null || currency === null ? null : { amount, currency };

/** Los precios de un aviso: sólo las revisiones que lo movieron o la baja. */
function pricesOf(
  revisions: Parameters<typeof priceHistory>[0],
): EvidenceListing["prices"] {
  const entries = [...priceHistory(revisions)].reverse();
  const kept: EvidenceListing["prices"][number][] = [];
  for (const entry of entries) {
    const price = priceOf(entry.priceAmount, entry.priceCurrency);
    const last = kept.at(-1);
    if (
      last !== undefined &&
      last.status === entry.status &&
      last.price?.amount === price?.amount &&
      last.price?.currency === price?.currency
    )
      continue;
    kept.push({
      on: entry.observedAt.slice(0, 10),
      price,
      status: entry.status,
    });
  }
  return kept.reverse();
}

/** La evidencia de la casa de un aviso, con sus negocios ya calculados. */
export function unitEvidenceOf(
  input: EvidenceInput,
  key: string,
  deals: ListingDeals,
): UnitEvidence {
  const { market, valuation, locations } = input;
  const unitId = market.units.unitOf.get(key);
  const members = [
    key,
    ...(unitId === undefined
      ? []
      : (market.units.members.get(unitId) ?? []).filter(
          (member) => member !== key,
        )),
  ];
  const own = new Set(members);
  const latest = market.listings.get(key)!.revisions.at(-1)!;
  const { facts } = latest;
  const location = locations.get(key) ?? null;
  const barrio = location?.barrio?.barrioKey ?? null;
  const zone =
    barrio === null ? [] : [barrio, ...(input.neighbors?.get(barrio) ?? [])];
  const unit = valuation.units.get(key);
  const segment = segmentOf(valuation, facts.propertyType, unit);
  const rentals = similarRentals(
    valuation,
    unit,
    barrio === null ? null : new Set(zone),
  );
  const rentSegment = valuation.rentals.segment;
  const { rent } = deals.cases;
  const rentsLikeHome = facts.propertyType !== "parking" && rentals !== null;
  return {
    version: UNIT_EVIDENCE_VERSION,
    listings: members.map((member) => {
      const listing = market.listings.get(member)!;
      const current = listing.revisions.at(-1)!;
      return {
        key: member,
        portal: listing.source,
        url: listing.canonicalUrl,
        status: current.status,
        firstSeenAt: listing.firstSeenAt,
        lastSeenAt: listing.lastSeenAt,
        price: priceOf(current.facts.priceAmount, current.facts.priceCurrency),
        expenses: priceOf(
          current.facts.expensesAmount,
          current.facts.expensesCurrency,
        ),
        prices: pricesOf(listing.revisions),
      };
    }),
    possibleDuplicates: [
      ...new Set(
        market.units.pending.flatMap(({ a, b }) =>
          own.has(a) && !own.has(b)
            ? [b]
            : own.has(b) && !own.has(a)
              ? [a]
              : [],
        ),
      ),
    ].sort(),
    location: {
      address: facts.addressDeclared,
      neighborhoodDeclared: facts.neighborhood,
      precision: location?.precision ?? null,
      barrioBasis:
        barrio === null ? null : (location!.barrioBasis ?? ("point" as const)),
      parcelStatus: location?.parcel.status ?? null,
      zoning:
        location === null
          ? null
          : {
              confidence: location.zoning.confidence,
              pattern:
                location.zoning.confidence === "unknown"
                  ? null
                  : location.zoning.pattern,
            },
    },
    fx: {
      price:
        facts.priceCurrency === "ARS"
          ? rateOn(input.rates, latest.observedAt.slice(0, 10))
          : null,
      works: deals.context.icc,
    },
    saleModel: segment === undefined ? null : modelOf(segment),
    rentModel:
      !rentsLikeHome || rentSegment === null
        ? null
        : {
            ...modelOf(rentSegment),
            monthlyUsd:
              rent.status === "computed" ? rent.market.monthlyUsd : null,
            peers: rentals.length,
            leftOut: leftOutRentals(valuation),
          },
    deals: dealLedgers(deals.context, deals.cases),
    comparables: {
      zone,
      direct: comparablesOf(valuation, key)
        .filter((peer) => !own.has(peer.key))
        .map(({ key: peer, distanceM, differences }) => ({
          key: peer,
          distanceM,
          differences,
        })),
      rentals: (rentals ?? []).map((rental) => rental.key),
    },
  };
}

function leftOutRentals({ rentals }: ListingValuationReading) {
  const count = (reason: RentalExclusion) =>
    [...rentals.excluded.values()].filter((own) => own === reason).length;
  return {
    furnished: rentals.furnished.length,
    temporary: count("temporary"),
    implausible_rent: count("implausible_rent"),
    implausible_area: count("implausible_area"),
  };
}

/**
 * Los alquileres con que se armó el modelo y, aparte, los amoblados: una vez
 * para todo el mercado.
 */
export function evidenceRentals(
  input: Pick<EvidenceInput, "market" | "valuation" | "locations">,
): readonly EvidenceRental[] {
  const { rentals } = input.valuation;
  return [...rentals.units, ...rentals.furnished].map((unit) => {
    const listing = input.market.listings.get(unit.key)!;
    const { facts } = listing.revisions.at(-1)!;
    return {
      key: unit.key,
      url: listing.canonicalUrl,
      address: facts.addressDeclared,
      propertyType: unit.propertyType,
      barrio: unit.barrio,
      barrioName: input.locations.get(unit.key)?.barrio?.name ?? null,
      monthlyUsd: Math.round(unit.priceUsd),
      areaM2: unit.areaM2,
      rooms: unit.rooms,
      bedrooms: facts.bedrooms,
      condition: unit.condition,
      kind: rentals.kinds.get(unit.key)!,
    };
  });
}

/** La casa de cada aviso que no es el principal: `clave → clave de la casa`. */
export function unitAliases(
  displays: Iterable<{ readonly members: readonly string[] }>,
): Readonly<Record<string, string>> {
  const aliases: Record<string, string> = {};
  for (const { members } of displays)
    for (const member of members.slice(1)) aliases[member] = members[0];
  return aliases;
}
