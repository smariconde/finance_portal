import {
  type BarrioNeighbors,
  nearestComparables,
  readSegment,
  SURFACE_BASIS,
  type AvmSegment,
  type AvmUnit,
  type Comparable,
} from "../domain/avm-comparable";
import type { PropertyType } from "../domain/listing-capture";
import { pointKey, type LocationReading } from "../domain/listing-location";
import type { ListingMarketReading } from "./listing-market";

/**
 * El valor de referencia de todo el mercado guardado (`F13-07`). Una unidad
 * —la misma casa en uno o más avisos (`listing-units-1.0.0`)— entra **una**
 * vez, con su precio vigente más bajo entre los avisos activos y los atributos
 * del aviso que lo pide. Sólo venta, sólo activas, sólo con superficie de su
 * base; los pesos pasan a dólares al mayorista del BCRA del día del precio o
 * del último publicado antes, con siete días como máximo (§10). Lo que no
 * entra se cuenta por motivo, nunca se completa.
 *
 * `1.1.0` (`F13-15`): cada unidad lleva el valor de la tierra alrededor del
 * punto de su lectura de ubicación, el atributo de `avm-comparable-1.2.0`.
 */
export const LISTING_VALUATION_VERSION = "listing-valuation-1.1.0";

const FX_MAX_AGE_DAYS = 7;
const DAY_MS = 86_400_000;

export type UsdArsRate = { readonly on: string; readonly arsPerUsd: number };

export type ExclusionReason =
  "not_for_sale" | "not_active" | "no_price" | "no_area" | "fx_unavailable";

export type ListingValuationReading = {
  readonly version: typeof LISTING_VALUATION_VERSION;
  readonly segments: ReadonlyMap<PropertyType, AvmSegment>;
  /** La unidad de cada aviso que entró, por su clave. */
  readonly units: ReadonlyMap<string, AvmUnit>;
  readonly excluded: Readonly<Record<ExclusionReason, number>>;
  /** El motivo de cada unidad que no entró, por la clave de la unidad. */
  readonly excludedUnits: ReadonlyMap<string, ExclusionReason>;
};

/** El tipo del día o el último antes, hasta siete días (un sábado usa el viernes). */
export function rateOn(
  rates: readonly UsdArsRate[],
  on: string,
): UsdArsRate | null {
  let best: UsdArsRate | null = null;
  for (const rate of rates) {
    if (rate.on > on) continue;
    if (best === null || rate.on > best.on) best = rate;
  }
  if (best === null) return null;
  return Date.parse(on) - Date.parse(best.on) > FX_MAX_AGE_DAYS * DAY_MS
    ? null
    : best;
}

export function readListingValuation(input: {
  readonly market: ListingMarketReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  /** Los barrios que se tocan; sin ellos, el barrio se contrae hacia la ciudad. */
  readonly neighbors?: BarrioNeighbors;
  /**
   * El valor de la tierra alrededor de cada punto, en $/m² de la valuación
   * (`land-value-index-1.0.0`), por `pointKey`. Sin él, el atributo falta.
   */
  readonly landValues?: ReadonlyMap<string, number>;
}): ListingValuationReading {
  const { market } = input;
  const excluded: Record<ExclusionReason, number> = {
    not_for_sale: 0,
    not_active: 0,
    no_price: 0,
    no_area: 0,
    fx_unavailable: 0,
  };
  const byType = new Map<PropertyType, AvmUnit[]>();
  const windows = new Map<PropertyType, { from: string; to: string }>();
  const unitOfListing = new Map<string, AvmUnit>();
  const excludedUnits = new Map<string, ExclusionReason>();
  const exclude = (unitKey: string, reason: ExclusionReason) => {
    excluded[reason] += 1;
    excludedUnits.set(unitKey, reason);
  };

  for (const [unitKey, members] of market.units.members) {
    const history = market.histories.get(unitKey)!;
    // El aviso que pide el precio vigente: el activo más barato en su moneda.
    const active = members
      .map((key) => ({ key, listing: market.listings.get(key)! }))
      .filter(({ listing }) => listing.revisions.at(-1)!.status === "active");
    const first = market.listings.get(members[0])!.revisions.at(-1)!.facts;
    if (first.operation !== "sale") {
      exclude(unitKey, "not_for_sale");
      continue;
    }
    if (active.length === 0) {
      exclude(unitKey, "not_active");
      continue;
    }
    const price = history.currentPrice;
    if (price === null) {
      exclude(unitKey, "no_price");
      continue;
    }
    const asking = active.find(({ listing }) => {
      const facts = listing.revisions.at(-1)!.facts;
      return (
        facts.priceAmount === price.amount &&
        facts.priceCurrency === price.currency
      );
    })!;
    const latest = asking.listing.revisions.at(-1)!;
    const facts = latest.facts;
    const basis = SURFACE_BASIS[facts.propertyType];
    const area = Number(
      basis === "covered"
        ? facts.coveredAreaM2
        : basis === "land"
          ? facts.landAreaM2
          : (facts.totalAreaM2 ?? facts.coveredAreaM2),
    );
    if (!(area > 0)) {
      exclude(unitKey, "no_area");
      continue;
    }
    const pricedOn = latest.observedAt.slice(0, 10);
    let priceUsd = Number(price.amount);
    if (price.currency === "ARS") {
      const rate = rateOn(input.rates, pricedOn);
      if (rate === null) {
        exclude(unitKey, "fx_unavailable");
        continue;
      }
      priceUsd /= rate.arsPerUsd;
    }
    const location = input.locations.get(asking.key);
    const point = location?.point ?? null;
    const unit: AvmUnit = {
      key: asking.key,
      propertyType: facts.propertyType,
      usdPerM2: priceUsd / area,
      priceUsd,
      areaM2: area,
      landAreaM2:
        facts.landAreaM2 === null || basis === "land"
          ? null
          : Number(facts.landAreaM2),
      rooms: facts.rooms,
      bathrooms: facts.bathrooms,
      parkingSpaces: facts.parkingSpaces,
      ageYears: facts.ageYears,
      floor: facts.floor,
      amenities: facts.amenities,
      condition: facts.condition,
      legalFlags: facts.legalFlags,
      barrio: location?.barrio?.barrioKey ?? null,
      landValue:
        point === null
          ? null
          : (input.landValues?.get(pointKey(point)) ?? null),
      month: pricedOn.slice(0, 7),
      latitude:
        point?.latitude ??
        (facts.latitude === null ? null : Number(facts.latitude)),
      longitude:
        point?.longitude ??
        (facts.longitude === null ? null : Number(facts.longitude)),
    };
    for (const member of members) unitOfListing.set(member, unit);
    const list = byType.get(facts.propertyType);
    if (list === undefined) byType.set(facts.propertyType, [unit]);
    else list.push(unit);
    const window = windows.get(facts.propertyType);
    windows.set(facts.propertyType, {
      from:
        window === undefined || history.firstSeenAt < window.from
          ? history.firstSeenAt
          : window.from,
      to:
        window === undefined || history.lastSeenAt > window.to
          ? history.lastSeenAt
          : window.to,
    });
  }

  const segments = new Map<PropertyType, AvmSegment>();
  for (const [propertyType, units] of byType) {
    segments.set(
      propertyType,
      readSegment({
        propertyType,
        units,
        window: windows.get(propertyType)!,
        neighbors: input.neighbors,
      }),
    );
  }
  return {
    version: LISTING_VALUATION_VERSION,
    segments,
    units: unitOfListing,
    excluded,
    excludedUnits,
  };
}

/** Los comparables de un aviso, dentro de su segmento. */
export function comparablesOf(
  reading: ListingValuationReading,
  listingKey: string,
): readonly Comparable[] {
  const subject = reading.units.get(listingKey);
  if (subject === undefined) return [];
  const peers = [...new Set(reading.units.values())].filter(
    (unit) => unit.propertyType === subject.propertyType,
  );
  return nearestComparables(subject, peers);
}
