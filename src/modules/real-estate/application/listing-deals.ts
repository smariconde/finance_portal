import { predictBand, type AvmUnit } from "../domain/avm-comparable";
import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
  type DevelopCase,
  type FlipCase,
  type LiveInCase,
} from "../domain/deal-cases";
import { DECLARED_ICC_CORDOBA, DEVELOPMENT } from "../domain/deal-parameters";
import type { LocationReading } from "../domain/listing-location";
import { envelopeOf } from "../domain/location-view";
import { OPPORTUNITY_PARAMETERS } from "../domain/opportunity-ranking";
import type { ListingMarketReading } from "./listing-market";
import {
  rateOn,
  type ListingValuationReading,
  type UsdArsRate,
} from "./listing-valuation";

/**
 * Los casos de un aviso (`F13-08`, tanda 1), armados al leer con lo guardado:
 * el valor de referencia, la ubicación, la zonificación y el ICC-Cba
 * declarado. No abre red ni escribe.
 */
export type ListingDeals = {
  readonly context: DealContext;
  readonly liveIn: LiveInCase;
  readonly flip: FlipCase;
  readonly develop: DevelopCase;
  /** Pide menos de la mitad del p25 de su banda (`opportunity-ranking-1.0.0`). */
  readonly farBelowBand: boolean;
};

/** El último día del mes, para leer el tipo de cambio con el que se convierte el ICC. */
function monthEnd(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

/** El ICC-Cba declarado en dólares al mayorista del cierre de su mes. */
export function iccInUsd(rates: readonly UsdArsRate[]): DealContext["icc"] {
  const rate = rateOn(rates, monthEnd(DECLARED_ICC_CORDOBA.month));
  if (rate === null) return null;
  return {
    month: DECLARED_ICC_CORDOBA.month,
    usdPerM2: Number(DECLARED_ICC_CORDOBA.arsPerM2) / rate.arsPerUsd,
    rateOn: rate.on,
    arsPerUsd: rate.arsPerUsd,
  };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** USD por m² construible de un lote valuado, o `null` sin envolvente. */
function incidenceOf(
  unit: AvmUnit,
  market: ListingMarketReading,
  locations: ReadonlyMap<string, LocationReading>,
): number | null {
  const reading = locations.get(unit.key);
  const facts = market.listings.get(unit.key)?.revisions.at(-1)?.facts;
  if (reading === undefined || facts === undefined) return null;
  const envelope = envelopeOf({
    reading,
    propertyType: unit.propertyType,
    landAreaM2: facts.landAreaM2,
  });
  if (envelope === null || envelope.status !== "computed") return null;
  const buildable = Number(envelope.buildableM2);
  return buildable > 0 ? unit.priceUsd / buildable : null;
}

export function readListingDeals(input: {
  readonly listingKey: string;
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
}): ListingDeals | null {
  const { listingKey, market, valuation, locations } = input;
  const listing = market.listings.get(listingKey);
  if (listing === undefined) return null;
  const facts = listing.revisions.at(-1)!.facts;
  if (facts.operation !== "sale") return null;
  const unit = valuation.units.get(listingKey);
  const location = locations.get(listingKey) ?? null;

  const segment = valuation.segments.get(facts.propertyType);
  // Terminada pide el p75 de su propia banda (`finished-value-1.0.0`).
  const reading =
    unit !== undefined && segment?.status === "published"
      ? segment.units.get(unit.key)
      : undefined;
  const finished =
    unit !== undefined && reading !== undefined
      ? {
          p50: reading.bandTotal.p50,
          p75: reading.bandTotal.p75,
          areaM2: unit.areaM2,
        }
      : null;

  const apartments = valuation.segments.get("apartment");
  const barrio = location?.barrio?.barrioKey ?? null;
  const typical = DEVELOPMENT.typicalUnit;
  const newApartmentPerM2 =
    apartments?.status === "published" && barrio !== null
      ? predictBand(apartments, {
          key: `${listingKey}#new-apartment`,
          propertyType: "apartment",
          usdPerM2: 0,
          priceUsd: 0,
          areaM2: typical.areaM2,
          landAreaM2: null,
          rooms: typical.rooms,
          bathrooms: typical.bathrooms,
          parkingSpaces: null,
          ageYears: 0,
          floor: null,
          amenities: [],
          condition: "new",
          legalFlags: [],
          barrio,
          month: input.now.slice(0, 7),
          latitude: null,
          longitude: null,
        }).perM2
      : null;

  const envelope =
    location === null
      ? null
      : envelopeOf({
          reading: location,
          propertyType: facts.propertyType,
          landAreaM2: facts.landAreaM2,
        });

  let barrioIncidence: DealContext["barrioIncidence"] = null;
  if (barrio !== null) {
    const peers = [...new Set(valuation.units.values())]
      .filter(
        (peer) =>
          peer.key !== unit?.key &&
          peer.barrio === barrio &&
          (peer.propertyType === "house" ||
            peer.propertyType === "ph" ||
            peer.propertyType === "land"),
      )
      .map((peer) => incidenceOf(peer, market, locations))
      .filter((value): value is number => value !== null);
    if (peers.length >= 3)
      barrioIncidence = {
        medianUsdPerM2: Math.round(median(peers)),
        n: peers.length,
      };
  }

  const context: DealContext = {
    listingKey,
    propertyType: facts.propertyType,
    condition: facts.condition,
    priceUsd: unit === undefined ? null : unit.priceUsd,
    coveredAreaM2:
      facts.coveredAreaM2 === null ? null : Number(facts.coveredAreaM2),
    icc: iccInUsd(input.rates),
    finished,
    newApartmentPerM2,
    envelope,
    located: location !== null,
    barrioIncidence,
  };
  return {
    context,
    liveIn: liveInCase(context),
    flip: flipCase(context),
    develop: developCase(context),
    farBelowBand:
      unit !== undefined &&
      reading !== undefined &&
      Math.round(unit.priceUsd) <
        reading.bandTotal.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction,
  };
}
