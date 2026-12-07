import {
  predictBand,
  type AvmSegment,
  type AvmUnit,
  type BarrioNeighbors,
} from "../domain/avm-comparable";
import {
  developCase,
  flipCase,
  liveInCase,
  type DealContext,
  type DevelopCase,
  type FlipCase,
  type LiveInCase,
} from "../domain/deal-cases";
import {
  DECLARED_ICC_CORDOBA,
  DEVELOPMENT,
  PARKING,
} from "../domain/deal-parameters";
import {
  parkingCase,
  type ParkingCase,
  type ParkingRent,
} from "../domain/deal-parking";
import {
  expandCase,
  expandPlan,
  remainingLandM2,
  type ExpandCase,
} from "../domain/deal-expand";
import {
  dealStress,
  type DealStress,
  type FinishedQuantiles,
} from "../domain/deal-stress";
import { bestUse, type BestUse } from "../domain/best-use";
import { pointKey, type LocationReading } from "../domain/listing-location";
import {
  foldPortfolio,
  visitRemodelScope,
  type PortfolioEntry,
  type PortfolioState,
} from "../domain/listing-portfolio";
import {
  DEAL_KINDS,
  type DealKind,
  type DealRow,
} from "../domain/deals-summary";
import { unitLimitOf } from "../domain/declared-unit-density";
import { envelopeOf } from "../domain/location-view";
import { OPPORTUNITY_PARAMETERS } from "../domain/opportunity-ranking";
import { purchasedObjectOf } from "../domain/purchased-object";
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
  readonly expand: ExpandCase;
  readonly parking: ParkingCase;
  /** Pide menos de la mitad del p25 de su banda (`opportunity-ranking-1.0.0`). */
  readonly farBelowBand: boolean;
  /** Las tres alturas de la banda total de la propia casa, para el estrés. */
  readonly finishedQuantiles: FinishedQuantiles | null;
};

/** El estrés de cada caso (`deal-stress-2.3.0`). */
export function stressesOf(
  deals: ListingDeals,
): Readonly<Record<DealKind, DealStress>> {
  const resultOf = (kind: DealKind) =>
    kind === "livein"
      ? deals.liveIn
      : kind === "flip"
        ? deals.flip
        : kind === "expand"
          ? deals.expand
          : kind === "parking"
            ? deals.parking
            : deals.develop;
  return Object.fromEntries(
    DEAL_KINDS.map((kind) => [
      kind,
      dealStress({
        kind,
        context: deals.context,
        result: resultOf(kind),
        finished: deals.finishedQuantiles,
      }),
    ]),
  ) as Record<DealKind, DealStress>;
}

/** El mejor uso (`best-use-1.2.0`) con el estrés ya calculado. */
export function bestUseOfDeals(
  deals: ListingDeals,
  stresses: Readonly<Record<DealKind, DealStress>> = stressesOf(deals),
): BestUse {
  return bestUse({
    flip: { result: deals.flip, stress: stresses.flip },
    develop: { result: deals.develop, stress: stresses.develop },
    expand: { result: deals.expand, stress: stresses.expand },
    parking: { result: deals.parking, stress: stresses.parking },
  });
}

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

/**
 * La incidencia de cada lote valuado (casa, PH o terreno con envolvente), por
 * la clave de su unidad, con su barrio. Se calcula una vez para todo el
 * mercado: la ficha de un aviso y el resumen de casos la comparten.
 */
export type LotIncidences = ReadonlyMap<
  string,
  { readonly barrio: string; readonly usdPerM2: number }
>;

export function lotIncidences(input: {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
}): LotIncidences {
  const index = new Map<string, { barrio: string; usdPerM2: number }>();
  for (const unit of new Set(input.valuation.units.values())) {
    if (
      unit.barrio === null ||
      !(
        unit.propertyType === "house" ||
        unit.propertyType === "ph" ||
        unit.propertyType === "land"
      )
    )
      continue;
    const value = incidenceOf(unit, input.market, input.locations);
    if (value !== null)
      index.set(unit.key, { barrio: unit.barrio, usdPerM2: value });
  }
  return index;
}

/** El barrio Centro, donde una playa mensual lleva techo (`deal-parking`). */
const ROOFED_BARRIO = "centro";

/**
 * El alquiler mensual de una cochera en dólares: la banda de los avisos
 * propios cuando hay `PARKING.minRentListings`, y si no el declarado, al
 * mayorista del día en que se declaró.
 */
export function parkingRent(input: {
  readonly market: ListingMarketReading;
  readonly rates: readonly UsdArsRate[];
}): ParkingRent | null {
  const asked: number[] = [];
  for (const [unitKey, members] of input.market.units.members) {
    const price = input.market.histories.get(unitKey)?.currentPrice ?? null;
    if (price === null) continue;
    const active = members
      .map((key) => input.market.listings.get(key)?.revisions.at(-1))
      .find(
        (revision) =>
          revision !== undefined &&
          revision.status === "active" &&
          revision.facts.operation === "rent" &&
          revision.facts.propertyType === "parking" &&
          revision.facts.priceAmount === price.amount &&
          revision.facts.priceCurrency === price.currency,
      );
    if (active === undefined) continue;
    const amount = Number(price.amount);
    if (price.currency === "USD") asked.push(amount);
    else {
      const rate = rateOn(input.rates, active.observedAt.slice(0, 10));
      if (rate !== null) asked.push(amount / rate.arsPerUsd);
    }
  }
  if (asked.length >= PARKING.minRentListings) {
    const sorted = [...asked].sort((a, b) => a - b);
    const at = (quantile: number) => {
      const position = (sorted.length - 1) * quantile;
      const low = Math.floor(position);
      const high = Math.ceil(position);
      return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
    };
    return {
      basis: "listings",
      n: sorted.length,
      usdPerMonth: { p25: at(0.25), p50: at(0.5), p75: at(0.75) },
    };
  }
  const rate = rateOn(input.rates, PARKING.rentDeclaredOn);
  if (rate === null) return null;
  const { p25, p50, p75 } = PARKING.rentArsPerMonth;
  return {
    basis: "declared",
    n: null,
    usdPerMonth: {
      p25: p25 / rate.arsPerUsd,
      p50: p50 / rate.arsPerUsd,
      p75: p75 / rate.arsPerUsd,
    },
  };
}

/** Unidades en venta de un tipo, valuadas en un conjunto de barrios. */
function unitsIn(
  valuation: ListingValuationReading,
  propertyType: AvmUnit["propertyType"],
  barrios: ReadonlySet<string>,
): number {
  let count = 0;
  for (const unit of new Set(valuation.units.values()))
    if (
      unit.propertyType === propertyType &&
      unit.barrio !== null &&
      barrios.has(unit.barrio)
    )
      count += 1;
  return count;
}

export function readListingDeals(input: {
  readonly listingKey: string;
  /** Precalculadas para todo el mercado; sin ellas se calculan acá. */
  readonly incidences?: LotIncidences;
  readonly parkingRent?: ParkingRent | null;
  /** Los barrios que se tocan, para la incidencia de la zona. */
  readonly neighbors?: BarrioNeighbors;
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
  /** La cartera del owner por aviso (`F13-10`): sus visitas mueven el alcance. */
  readonly portfolio?: ReadonlyMap<string, readonly PortfolioEntry[]>;
  /** El valor de la tierra por punto (`land-value-index-1.0.0`). */
  readonly landValues?: ReadonlyMap<string, number>;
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
          // El departamento se vende donde está el lote: su tierra es la del lote.
          landValue:
            location?.point == null
              ? null
              : (input.landValues?.get(pointKey(location.point)) ?? null),
          month: input.now.slice(0, 7),
          latitude: null,
          longitude: null,
        }).perM2
      : null;
  const zone =
    barrio === null
      ? null
      : new Set([barrio, ...(input.neighbors?.get(barrio) ?? [])]);
  const apartmentPeers =
    zone === null ? null : unitsIn(valuation, "apartment", zone);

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
    const index =
      input.incidences ?? lotIncidences({ market, valuation, locations });
    const peersIn = (barrios: ReadonlySet<string>) =>
      [...index]
        .filter(
          ([key, entry]) => key !== unit?.key && barrios.has(entry.barrio),
        )
        .map(([, entry]) => entry.usdPerM2);
    const own = peersIn(new Set([barrio]));
    const peers = own.length >= 3 ? own : peersIn(zone!);
    if (peers.length >= 3)
      barrioIncidence = {
        medianUsdPerM2: Math.round(median(peers)),
        n: peers.length,
        scope: own.length >= 3 ? "barrio" : "zone",
      };
  }

  const visitScope = visitRemodelScope(
    unitVisits(market, listingKey, input.portfolio),
    facts.condition,
  );
  const context: DealContext = {
    listingKey,
    propertyType: facts.propertyType,
    purchasedObject: purchasedObjectOf({
      propertyType: facts.propertyType,
      location,
    }),
    ...(location !== null &&
    location.zoning.confidence !== "unknown" &&
    envelope?.status === "computed"
      ? {
          unitLimit: unitLimitOf(
            location.zoning.pattern,
            Number(envelope.landAreaM2),
          ),
        }
      : {}),
    condition: facts.condition,
    priceUsd: unit === undefined ? null : unit.priceUsd,
    coveredAreaM2:
      facts.coveredAreaM2 === null ? null : Number(facts.coveredAreaM2),
    icc: iccInUsd(input.rates),
    finished,
    newApartmentPerM2,
    apartmentPeers,
    envelope,
    located: location !== null,
    barrioIncidence,
    // Sólo cuando la visita decide algo: sin ella el hash no se mueve.
    ...(visitScope === null ? {} : { visitScope }),
  };
  return {
    context,
    liveIn: liveInCase(context),
    flip: flipCase(context),
    develop: developCase(context),
    expand: expandCase(context, houseFactorOf(context, unit, segment)),
    parking: parkingCase(context, {
      rent:
        input.parkingRent === undefined
          ? parkingRent({ market, rates: input.rates })
          : input.parkingRent,
      peers: zone === null ? null : unitsIn(valuation, "parking", zone),
      roofRequired: barrio === ROOFED_BARRIO,
    }),
    farBelowBand:
      unit !== undefined &&
      reading !== undefined &&
      Math.round(unit.priceUsd) <
        reading.bandTotal.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction,
    finishedQuantiles:
      reading === undefined
        ? null
        : {
            p25: reading.bandTotal.p25,
            p50: reading.bandTotal.p50,
            p75: reading.bandTotal.p75,
          },
  };
}

/**
 * Cuánto vale la casa sin el patio que ocupan las unidades nuevas
 * (`deal-expand-1.0.0`), sobre lo que vale con todo el terreno: el mismo modelo
 * de su tipo con las dos superficies. Nunca más de uno.
 */
function houseFactorOf(
  context: DealContext,
  unit: AvmUnit | undefined,
  segment: AvmSegment | undefined,
): number {
  const { envelope } = context;
  const plan = expandPlan(context);
  if (
    plan === null ||
    unit === undefined ||
    segment?.status !== "published" ||
    envelope?.status !== "computed"
  )
    return 1;
  const valueWith = (landAreaM2: number) =>
    predictBand(segment, { ...unit, landAreaM2 }).total.p50;
  const whole = valueWith(Number(envelope.landAreaM2));
  const remaining = remainingLandM2(envelope, plan);
  return whole > 0 && remaining > 0
    ? Math.min(1, valueWith(remaining) / whole)
    : 1;
}

/**
 * Las visitas del owner a la casa: las de cualquier aviso de su unidad
 * (`listing-units-1.0.0`), porque la misma casa publicada por dos
 * inmobiliarias es una sola visita. De la más reciente a la más vieja.
 */
export function unitVisits(
  market: ListingMarketReading,
  listingKey: string,
  portfolio: ReadonlyMap<string, readonly PortfolioEntry[]> | undefined,
): PortfolioState["visits"] {
  if (portfolio === undefined || portfolio.size === 0) return [];
  const unitId = market.units.unitOf.get(listingKey);
  const members =
    unitId === undefined
      ? [listingKey]
      : (market.units.members.get(unitId) ?? [listingKey]);
  const visits = members.flatMap(
    (member) => foldPortfolio(portfolio.get(member) ?? []).visits,
  );
  return [...visits].sort((a, b) =>
    a.visitedOn === b.visitedOn
      ? b.recordedAt.localeCompare(a.recordedAt)
      : a.visitedOn < b.visitedOn
        ? 1
        : -1,
  );
}

/**
 * Los casos de todo el mercado (`deals-summary-1.2.0`): una fila por unidad
 * activa en venta, con el aviso que pide el precio vigente. Lo que no está en
 * venta o ya no está activo no es un caso.
 */
export function readAllDeals(input: {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly now: string;
  readonly neighbors?: BarrioNeighbors;
  readonly portfolio?: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly landValues?: ReadonlyMap<string, number>;
}): DealRow[] {
  const rows: DealRow[] = [];
  for (const { key, deals } of activeSaleDeals(input))
    rows.push({
      key,
      propertyType: deals.context.propertyType,
      barrio: input.locations.get(key)?.barrio?.barrioKey ?? null,
      priceUsd:
        deals.context.priceUsd === null
          ? null
          : Math.round(deals.context.priceUsd),
      farBelowBand: deals.farBelowBand,
      liveIn: deals.liveIn,
      flip: deals.flip,
      develop: deals.develop,
      expand: deals.expand,
      parking: deals.parking,
    });
  return rows;
}

type MarketDealsInput = Parameters<typeof readAllDeals>[0];

/** Una vez por unidad activa en venta, con el aviso que pide el precio vigente. */
function* activeSaleDeals(input: MarketDealsInput): Generator<{
  readonly unitKey: string;
  readonly key: string;
  readonly deals: ListingDeals;
}> {
  const incidences = lotIncidences(input);
  const rent = parkingRent(input);
  for (const [unitKey, members] of input.market.units.members) {
    const excluded = input.valuation.excludedUnits.get(unitKey);
    if (excluded === "not_for_sale" || excluded === "not_active") continue;
    const key = input.valuation.units.get(members[0])?.key ?? members[0];
    const deals = readListingDeals({
      ...input,
      listingKey: key,
      incidences,
      parkingRent: rent,
    });
    if (deals !== null) yield { unitKey, key, deals };
  }
}

/**
 * El mejor uso de cada unidad activa en venta (`best-use-1.2.0`, `F13-20`),
 * por la clave de su unidad: lo que ordena Oportunidades.
 */
export function readBestUses(
  input: MarketDealsInput,
): ReadonlyMap<string, BestUse> {
  const uses = new Map<string, BestUse>();
  for (const { unitKey, deals } of activeSaleDeals(input))
    uses.set(unitKey, bestUseOfDeals(deals));
  return uses;
}
