import {
  BREAKEVEN_KINDS,
  dealBreakeven,
  type BreakevenKind,
  type DealBreakeven,
} from "../domain/deal-breakeven";
import {
  predictBand,
  type AvmBand,
  type AvmSegment,
  type AvmUnit,
  type BarrioNeighbors,
} from "../domain/avm-comparable";
import {
  developCase,
  flipCase,
  liveInCase,
  LIVES_IN,
  type DealContext,
} from "../domain/deal-cases";
import {
  DEVELOPMENT,
  PARKING,
  REMODEL_SCOPES,
  RENTAL,
  type RemodelScope,
} from "../domain/deal-parameters";
import type { DealParameters } from "../domain/deal-settings";
import {
  parkingCase,
  type ComputedParkingCase,
  type ParkingRent,
} from "../domain/deal-parking";
import type { Condition } from "../domain/listing-capture";
import { parkingDemandAt, type ParkingDemand } from "../domain/parking-demand";
import { expandCase, expandPlan, remainingLandM2 } from "../domain/deal-expand";
import { DEAL_KINDS, type DealKind } from "../domain/deal-kinds";
import { rentCase, type RentMarket } from "../domain/deal-rent";
import {
  dealStress,
  type DealCases,
  type DealStress,
} from "../domain/deal-stress";
import { dealFigures } from "../domain/deal-figures";
import { dealLedgers } from "../domain/deal-ledger";
import { bestUse, type BestUse } from "../domain/best-use";
import { bestUseVerdict, type Verdict } from "../domain/best-use-verdict";
import { surfaceState, type SurfaceState } from "../domain/listing-confidence";
import {
  marketLandRatio,
  type LandValuePlausibility,
  type MarketLandRatio,
} from "../domain/land-value-plausibility";
import { assessListing, type ListingQuality } from "../domain/listing-quality";
import { titleMarks, type TitleMarks } from "../domain/listing-title";
import type { CandidateSignals } from "../domain/opportunity-ranking";
import { pointKey, type LocationReading } from "../domain/listing-location";
import {
  foldPortfolio,
  remodelScopeDecision,
  VISIT_REMODEL_SCOPE_VERSION,
  type PortfolioEntry,
  type PortfolioState,
  type ScopeChoice,
  type VisitScope,
} from "../domain/listing-portfolio";
import { unitLimitOf } from "../domain/declared-unit-density";
import { envelopeOf } from "../domain/location-view";
import { OPPORTUNITY_PARAMETERS } from "../domain/opportunity-ranking";
import { ownsWholeParcel, purchasedObjectOf } from "../domain/purchased-object";
import type { ApartmentCells } from "./apartment-buildings";
import type { ListingMarketReading } from "./listing-market";
import {
  rateOn,
  segmentOf,
  type ListingValuationReading,
  type UsdArsRate,
} from "./listing-valuation";

/**
 * Los casos de un aviso (`F13-08`), armados al leer con lo guardado: el valor
 * de referencia, los alquileres, la ubicación, la zonificación y los parámetros
 * del owner (`deal-settings-1.0.0`). No abre red ni escribe.
 */
export type ListingDeals = {
  readonly context: DealContext;
  readonly cases: DealCases;
  /** El estrés de cada caso (`deal-stress-4.0.0`). */
  readonly stresses: Readonly<Record<DealKind, DealStress>>;
  /** Qué tiene que salir bien en cada negocio (`deal-breakeven-1.1.0`). */
  readonly breakevens: Readonly<Record<BreakevenKind, DealBreakeven>>;
  /** Pide menos de la mitad del p25 de su banda (`opportunity-ranking-1.0.0`). */
  readonly farBelowBand: boolean;
  /** Con algún motivo, «Revisar» (`listing-quality-1.0.0`, `F15-01`). */
  readonly quality: ListingQuality;
  readonly landPlausibility: LandValuePlausibility;
  readonly title: TitleMarks;
};

/** El mejor uso (`best-use-2.0.0`) de un aviso. */
export function bestUseOfDeals(deals: ListingDeals): BestUse {
  return bestUse(
    deals.cases,
    deals.stresses,
    deals.context.parameters.businesses,
    {
      breakevens: deals.breakevens,
      figures: Object.fromEntries(
        dealLedgers(deals.context, deals.cases).map((ledger) => [
          ledger.kind,
          dealFigures(ledger),
        ]),
      ),
    },
  );
}

/**
 * El veredicto del mejor uso si la obra fuera completa (`F15-01`): sólo cuando
 * el aviso no publica estado y ninguna visita eligió el alcance, que es cuando
 * los casos presupuestan terminaciones sin saberlo. Se recalcula con otro
 * contexto y no se guarda: el alcance por defecto y los hashes no se mueven.
 */
export function fullWorksVerdict(deals: ListingDeals): Verdict | null {
  const { context } = deals;
  if (context.condition !== "unknown" || context.visitScope !== undefined)
    return null;
  const { cases, stresses } = dealsWithScope(deals, "full");
  return bestUseVerdict(
    bestUse(cases, stresses, context.parameters.businesses),
  );
}

/** Los casos y sus estreses con otra obra; sólo vivir y remodelar cambian. */
function dealsWithScope(deals: ListingDeals, scope: RemodelScope) {
  const context: DealContext = {
    ...deals.context,
    visitScope: {
      version: VISIT_REMODEL_SCOPE_VERSION,
      scope,
      basis: "visit_rule",
      visitedOn: "",
      reasons: [],
    },
  };
  // Alquilar también la lee, pero no compite en el mejor uso.
  const cases: DealCases = {
    ...deals.cases,
    livein: liveInCase(context),
    flip: flipCase(context),
  };
  const stresses = {
    ...deals.stresses,
    livein: dealStress({ kind: "livein", context, cases }),
    flip: dealStress({ kind: "flip", context, cases }),
  };
  return { cases, stresses };
}

export type ScopeOutcome = {
  readonly scope: RemodelScope;
  /** Remodelar y vender con esa obra; `null` sin caso. */
  readonly flip: Extract<DealStress, { status: "computed" }> | null;
};

/**
 * Qué da remodelar con cada obra (`F15-19`): el veredicto de un aviso sin estado
 * publicado depende de esto, así que la ficha muestra las tres cuentas y deja
 * elegir. Vacío donde no hay casa que remodelar.
 */
export function scopeOutcomes(deals: ListingDeals): readonly ScopeOutcome[] {
  if (!LIVES_IN.has(deals.context.propertyType)) return [];
  return REMODEL_SCOPES.map((scope) => {
    const { flip } = dealsWithScope(deals, scope).stresses;
    return { scope, flip: flip.status === "computed" ? flip : null };
  });
}

/**
 * La playa supuesta (`F15-19`): la cuenta cuando sólo falta demanda de cocheras
 * comprobada, con su estrés y sus quiebres. No compite ni se guarda.
 */
export function assumedParking(deals: ListingDeals): {
  readonly result: ComputedParkingCase;
  readonly stress: Extract<DealStress, { status: "computed" }>;
  readonly breakeven: DealBreakeven;
} | null {
  const { context } = deals;
  const { parking } = deals.cases;
  if (parking.status === "computed" || parking.assumed === undefined)
    return null;
  const cases: DealCases = { ...deals.cases, parking: parking.assumed };
  const stress = dealStress({ kind: "parking", context, cases });
  if (stress.status !== "computed") return null;
  return {
    result: parking.assumed,
    stress,
    breakeven: dealBreakeven({
      kind: "parking",
      context,
      cases,
      saleCurve: null,
    }),
  };
}

/** El último día del mes, para leer el tipo de cambio con el que se convierte el ICC. */
function monthEnd(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

/** El ICC-Cba en dólares al mayorista del cierre de su mes. */
export function iccInUsd(
  rates: readonly UsdArsRate[],
  { iccMonth, iccArsPerM2 }: DealParameters,
): DealContext["icc"] {
  const rate = rateOn(rates, monthEnd(iccMonth));
  if (rate === null) return null;
  return {
    month: iccMonth,
    usdPerM2: iccArsPerM2 / rate.arsPerUsd,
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
 * mayorista del día en que se declaró, con el mismo ±30 % que midió `F13-24`.
 */
export function parkingRent(input: {
  readonly market: ListingMarketReading;
  readonly rates: readonly UsdArsRate[];
  readonly parameters: DealParameters;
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
  const { parkingRentArs, parkingRentOn } = input.parameters;
  const rate = rateOn(input.rates, parkingRentOn);
  if (rate === null) return null;
  const declared = PARKING.rentArsPerMonth;
  const at = (ars: number) => (parkingRentArs * ars) / declared.p50;
  return {
    basis: "declared",
    n: null,
    usdPerMonth: {
      p25: at(declared.p25) / rate.arsPerUsd,
      p50: at(declared.p50) / rate.arsPerUsd,
      p75: at(declared.p75) / rate.arsPerUsd,
    },
  };
}

/** Los metros cubiertos publicados o, sin ellos, los estimados por el lote. */
export function coveredAreaOf(
  facts: { readonly coveredAreaM2: string | null },
  unit: AvmUnit | undefined,
): number | null {
  if (facts.coveredAreaM2 !== null) return Number(facts.coveredAreaM2);
  return unit?.areaEstimate === undefined ? null : unit.areaM2;
}

/** Con metros estimados no falta la superficie que valúa: se dice aparte. */
export function surfacesOf(
  facts: Parameters<typeof surfaceState>[0],
  unit: AvmUnit | undefined,
): SurfaceState {
  return unit?.areaEstimate === undefined ? surfaceState(facts) : "coherent";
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

/**
 * La demanda de cocheras alrededor del aviso. Un pin que comparten varios
 * avisos no dice dónde está el lote —el «Córdoba» de un geocodificador cae en
 * el Centro, donde sobra demanda—, así que ahí no se sabe.
 */
function parkingDemandOf(
  location: LocationReading | null,
  cells: ApartmentCells | null | undefined,
): ParkingDemand | null {
  if (cells == null || location?.point == null) return null;
  if (location.precision === "portal_pin_shared") return null;
  return parkingDemandAt(cells, location.point);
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
  /** Con qué números se calcula. */
  readonly parameters: DealParameters;
  readonly now: string;
  /** La cartera del owner por aviso (`F13-10`): sus visitas mueven el alcance. */
  readonly portfolio?: ReadonlyMap<string, readonly PortfolioEntry[]>;
  /** El valor de la tierra por punto (`land-value-index-1.0.0`). */
  readonly landValues?: ReadonlyMap<string, number>;
  /** Los edificios en PH por celda (`parking-demand-1.0.0`); `null` sin capa. */
  readonly apartments?: ApartmentCells | null;
  /** Precalculada para todo el mercado; sin ella se mide acá. */
  readonly landRatio?: MarketLandRatio;
}): ListingDeals | null {
  const { listingKey, market, valuation, locations } = input;
  const listing = market.listings.get(listingKey);
  if (listing === undefined) return null;
  const facts = listing.revisions.at(-1)!.facts;
  if (facts.operation !== "sale") return null;
  const unit = valuation.units.get(listingKey);
  const location = locations.get(listingKey) ?? null;

  const segment = segmentOf(valuation, facts.propertyType, unit);
  const reading =
    unit !== undefined && segment?.status === "published"
      ? segment.units.get(unit.key)
      : undefined;
  const band =
    unit !== undefined && reading !== undefined
      ? { ...reading.bandTotal, areaM2: unit.areaM2 }
      : null;

  const apartments = valuation.segments.get("apartment");
  const barrio = location?.barrio?.barrioKey ?? null;
  const typical = DEVELOPMENT.typicalUnit;
  const newApartmentPerM2 =
    apartments?.status === "published" && barrio !== null
      ? newPremium(
          predictBand(apartments, {
            key: `${listingKey}#new-apartment`,
            propertyType: "apartment",
            usdPerM2: 0,
            priceUsd: 0,
            areaM2: typical.areaM2,
            landAreaM2: null,
            rooms: typical.rooms,
            bedrooms: null,
            bathrooms: typical.bathrooms,
            parkingSpaces: null,
            ageYears: null,
            floor: null,
            amenities: [],
            condition: "unknown",
            legalFlags: [],
            detailSeen: false,
            barrio,
            // El departamento se vende donde está el lote: su tierra es la del lote.
            landValue:
              location?.point == null
                ? null
                : (input.landValues?.get(pointKey(location.point)) ?? null),
            month: input.now.slice(0, 7),
            latitude: null,
            longitude: null,
          }).perM2,
          input.parameters,
        )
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

  const visitScope = unitRemodelScope(
    market,
    listingKey,
    input.portfolio,
    facts.condition,
  );
  const context: DealContext = {
    listingKey,
    parameters: input.parameters,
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
    coveredAreaM2: coveredAreaOf(facts, unit),
    icc: iccInUsd(input.rates, input.parameters),
    band,
    newApartmentPerM2,
    apartmentPeers,
    envelope,
    located: location !== null,
    barrioIncidence,
    // Sólo cuando la visita decide algo: sin ella el hash no se mueve.
    ...(visitScope === null ? {} : { visitScope }),
  };
  const spaceRent =
    input.parkingRent === undefined ? parkingRent(input) : input.parkingRent;
  const parkingPeers =
    zone === null ? null : unitsIn(valuation, "parking", zone);
  const cases: DealCases = {
    livein: liveInCase(context),
    flip: flipCase(context),
    rent: rentCase(
      context,
      facts.propertyType === "parking"
        ? {
            monthlyUsd: spaceRent?.usdPerMonth ?? null,
            basis: spaceRent?.basis ?? "declared",
            n: spaceRent?.n ?? null,
            peers: parkingPeers,
          }
        : homeRent(valuation, unit, zone),
    ),
    develop: developCase(context),
    expand: expandCase(context, houseFactorOf(context, unit, segment)),
    parking: parkingCase(context, {
      rent: spaceRent,
      demand: parkingDemandOf(location, input.apartments),
      roofRequired: barrio === ROOFED_BARRIO,
    }),
  };
  const farBelowBand =
    unit !== undefined &&
    reading !== undefined &&
    Math.round(unit.priceUsd) <
      reading.bandTotal.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction;
  const assessed = assessListing({
    farBelowBand,
    percentile: reading?.percentile ?? null,
    detailSeen: listing.revisions.at(-1)!.detailSeen,
    surfaces: surfacesOf(facts, unit),
    wholeParcel: ownsWholeParcel(context.purchasedObject),
    unit: unit ?? null,
    landRatio:
      input.landRatio ?? marketLandRatio(new Set(valuation.units.values())),
  });
  // El reparto de residuos de lo que vende cada negocio: la casa en flip, el
  // departamento a estrenar en desarrollo y ampliar.
  const houseCurve =
    segment?.status === "published" ? segment.residualCurve : null;
  const apartmentCurve =
    apartments?.status === "published" ? apartments.residualCurve : null;
  return {
    context,
    cases,
    stresses: Object.fromEntries(
      DEAL_KINDS.map((kind) => [kind, dealStress({ kind, context, cases })]),
    ) as Record<DealKind, DealStress>,
    breakevens: Object.fromEntries(
      BREAKEVEN_KINDS.map((kind) => [
        kind,
        dealBreakeven({
          kind,
          context,
          cases,
          saleCurve: kind === "flip" ? houseCurve : apartmentCurve,
        }),
      ]),
    ) as Record<BreakevenKind, DealBreakeven>,
    farBelowBand,
    quality: assessed.quality,
    landPlausibility: assessed.landPlausibility,
    title: titleMarks(facts.legalFlags),
  };
}

/** Uno a estrenar pide más que uno medio del barrio. */
function newPremium(band: AvmBand, p: DealParameters): AvmBand {
  const factor = 1 + p.newPremium;
  return {
    p25: Math.round(band.p25 * factor),
    p50: Math.round(band.p50 * factor),
    p75: Math.round(band.p75 * factor),
  };
}

/**
 * Los alquileres parecidos que respaldan el de una vivienda: en su barrio o los
 * que lo tocan, de la mitad al doble de superficie. `null` sin barrio o sin
 * unidad.
 */
export function similarRentals(
  valuation: ListingValuationReading,
  unit: AvmUnit | undefined,
  zone: ReadonlySet<string> | null,
): readonly AvmUnit[] | null {
  if (unit === undefined || zone === null) return null;
  return valuation.rentals.units.filter(
    (rental) =>
      rental.barrio !== null &&
      zone.has(rental.barrio) &&
      rental.areaM2 >= unit.areaM2 * RENTAL.peerAreaRange.from &&
      rental.areaM2 <= unit.areaM2 * RENTAL.peerAreaRange.to,
  );
}

/** Por cuánto se alquila una vivienda así, según los avisos guardados. */
function homeRent(
  valuation: ListingValuationReading,
  unit: AvmUnit | undefined,
  zone: ReadonlySet<string> | null,
): RentMarket {
  const { segment } = valuation.rentals;
  const published = segment?.status === "published" ? segment : null;
  return {
    monthlyUsd:
      published === null ||
      unit === undefined ||
      !LIVES_IN.has(unit.propertyType)
        ? null
        : predictBand(published, { ...unit, landAreaM2: null }).total,
    basis: "listings",
    n: published?.n ?? null,
    peers: similarRentals(valuation, unit, zone)?.length ?? null,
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
  const visits = unitMembers(market, listingKey).flatMap(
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

/** Los avisos de la misma casa. */
function unitMembers(
  market: ListingMarketReading,
  listingKey: string,
): readonly string[] {
  const unitId = market.units.unitOf.get(listingKey);
  return unitId === undefined
    ? [listingKey]
    : (market.units.members.get(unitId) ?? [listingKey]);
}

/**
 * La obra que decidió el owner para la casa, por sus visitas o a mano
 * (`owner-remodel-scope-1.0.0`): la última elección en cualquier aviso de la
 * unidad. `null`, el estado publicado.
 */
export function unitRemodelScope(
  market: ListingMarketReading,
  listingKey: string,
  portfolio: ReadonlyMap<string, readonly PortfolioEntry[]> | undefined,
  condition: Condition,
): VisitScope | null {
  if (portfolio === undefined || portfolio.size === 0) return null;
  let choice: ScopeChoice | null = null;
  for (const member of unitMembers(market, listingKey)) {
    const own = foldPortfolio(portfolio.get(member) ?? []).scopeChoice;
    if (own !== null && (choice === null || own.recordedAt > choice.recordedAt))
      choice = own;
  }
  return remodelScopeDecision(
    unitVisits(market, listingKey, portfolio),
    choice,
    condition,
  );
}

type MarketDealsInput = {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  readonly rates: readonly UsdArsRate[];
  readonly parameters: DealParameters;
  readonly now: string;
  readonly neighbors?: BarrioNeighbors;
  readonly portfolio?: ReadonlyMap<string, readonly PortfolioEntry[]>;
  readonly landValues?: ReadonlyMap<string, number>;
  readonly apartments?: ApartmentCells | null;
};

/** Una vez por unidad activa en venta, con el aviso que pide el precio vigente. */
function* activeSaleDeals(input: MarketDealsInput): Generator<{
  readonly unitKey: string;
  readonly key: string;
  readonly deals: ListingDeals;
}> {
  const incidences = lotIncidences(input);
  const rent = parkingRent(input);
  const landRatio = marketLandRatio(new Set(input.valuation.units.values()));
  for (const [unitKey, members] of input.market.units.members) {
    const excluded = input.valuation.excludedUnits.get(unitKey);
    if (excluded === "not_for_sale" || excluded === "not_active") continue;
    const key = input.valuation.units.get(members[0])?.key ?? members[0];
    const deals = readListingDeals({
      ...input,
      listingKey: key,
      incidences,
      parkingRent: rent,
      landRatio,
    });
    if (deals !== null) yield { unitKey, key, deals };
  }
}

/**
 * El mejor uso de cada unidad activa en venta (`best-use-2.0.0`, `F13-20`),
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

export type UnitDealReading = {
  readonly bestUse: BestUse;
  readonly signals: CandidateSignals;
};

/**
 * El mejor uso de cada unidad activa en venta con lo que la lista necesita
 * para decidir si se puede creer (`F15-01`): superficies, parcela entera y el
 * veredicto con la obra completa cuando el estado no se publica.
 */
export function readUnitDeals(
  input: MarketDealsInput,
  /** Los negocios de cada casa, para quien publica su evidencia (`F15-15`). */
  onDeals?: (key: string, deals: ListingDeals) => void,
): ReadonlyMap<string, UnitDealReading> {
  const readings = new Map<string, UnitDealReading>();
  for (const { unitKey, key, deals } of activeSaleDeals(input)) {
    onDeals?.(key, deals);
    const facts = input.market.listings.get(key)!.revisions.at(-1)!.facts;
    const use = bestUseOfDeals(deals);
    const verdict = bestUseVerdict(use);
    readings.set(unitKey, {
      bestUse: use,
      signals: {
        surfaces: surfacesOf(facts, input.valuation.units.get(key)),
        wholeParcel: ownsWholeParcel(deals.context.purchasedObject),
        // Sólo importa cuando hoy pasa o casi: es lo que la tarjeta avisa.
        ifFullWorks:
          verdict === "passes" || verdict === "almost"
            ? fullWorksVerdict(deals)
            : null,
      },
    });
  }
  return readings;
}
