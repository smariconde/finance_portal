import {
  type BarrioNeighbors,
  nearestComparables,
  readSegment,
  SURFACE_BASIS,
  type AvmSegment,
  type AvmUnit,
  type Comparable,
} from "../domain/avm-comparable";
import {
  LOT_VALUED,
  valueByLot,
  type LotSubject,
} from "../domain/lot-valuation";
import type { PropertyType } from "../domain/listing-capture";
import type { ListingRevision } from "../domain/listing-revisions";
import type { UnitHistory } from "../domain/listing-price-history";
import { pointKey, type LocationReading } from "../domain/listing-location";
import {
  implausibleRent,
  rentalKindOf,
  type RentalKind,
} from "../domain/rental-terms";
import type { UnsizedUnit } from "../domain/pending-details";
import { zonePairsReader, type ZonePairs } from "../domain/zone-pairs";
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
 *
 * `1.2.0` (`F13-30`): los alquileres de vivienda —departamentos, casas y PH,
 * juntos porque por separado no llegan a treinta— forman su propio segmento,
 * con el mismo modelo sobre el alquiler mensual por m² cubierto. Medido: 83
 * avisos, error mediano 19,4 %, cobertura 49 %. Un precio hecho sólo de unos
 * (USD 111.111, el que se carga para no publicar ninguno) cuenta como
 * `no_price`: si entra, abre la lista como el mejor negocio.
 *
 * `1.3.0` (`F15-16`): la renta de una casa sale sólo de alquileres a dos años
 * que pueden ser un precio por mes (`rental-terms-1.0.0`). Lo amoblado va
 * aparte, a la vista; lo temporario —que cobra por noche— y lo imposible quedan
 * afuera por su motivo. Un aviso que no dice cómo se alquila entra como
 * `unknown`: son casi todos.
 *
 * `1.4.0` (`F15-24`): una casa que publica su lote y no sus metros cubiertos
 * —casi todas las de La Voz— se valúa por el lote (`lot-valuation-1.0.0`). Está
 * en `units` con `areaEstimate` y se lee con `segmentOf`; lo que compara o
 * enseña usa `measuredUnits`, sin ella.
 */
export const LISTING_VALUATION_VERSION = "listing-valuation-1.4.0";

const FX_MAX_AGE_DAYS = 7;
const DAY_MS = 86_400_000;
const PLACEHOLDER_PRICE = /^1{4,}(\.0+)?$/u;

export type UsdArsRate = { readonly on: string; readonly arsPerUsd: number };

export type ExclusionReason =
  "not_for_sale" | "not_active" | "no_price" | "no_area" | "fx_unavailable";

/** Por qué un alquiler publicado no entra a ninguna muestra. */
export type RentalExclusion =
  "temporary" | "implausible_rent" | "implausible_area";

export type ListingValuationReading = {
  readonly version: typeof LISTING_VALUATION_VERSION;
  readonly segments: ReadonlyMap<PropertyType, AvmSegment>;
  /**
   * El segmento de las casas valuadas por su lote (`lot-valuation-1.0.0`), si
   * hay alguna: se elige con `segmentOf`.
   */
  readonly lotSegments?: ReadonlyMap<PropertyType, AvmSegment>;
  /** La unidad de cada aviso que entró, por su clave. */
  readonly units: ReadonlyMap<string, AvmUnit>;
  readonly excluded: Readonly<Record<ExclusionReason, number>>;
  /** El motivo de cada unidad que no entró, por la clave de la unidad. */
  readonly excludedUnits: ReadonlyMap<string, ExclusionReason>;
  /** Lo que se sabe de cada `no_area`, por unidad (`pending-details-1.0.0`). */
  readonly unsized: ReadonlyMap<string, UnsizedUnit>;
  /** Los alquileres de vivienda: `usdPerM2` y `priceUsd` son por mes. */
  readonly rentals: {
    readonly units: readonly AvmUnit[];
    /** Los amoblados, fuera del modelo y del respaldo local. */
    readonly furnished: readonly AvmUnit[];
    /** Cómo se alquila cada una de las de arriba, por su clave. */
    readonly kinds: ReadonlyMap<string, RentalKind>;
    /** Los que no pueden leerse como un alquiler mensual, por su clave. */
    readonly excluded: ReadonlyMap<string, RentalExclusion>;
    /** `null` sin ningún aviso de alquiler. */
    readonly segment: AvmSegment | null;
  };
};

/** El segmento con que se lee una casa: el de su lote si se valuó por él. */
export function segmentOf(
  valuation: Pick<ListingValuationReading, "segments" | "lotSegments">,
  propertyType: PropertyType,
  unit: AvmUnit | undefined,
): AvmSegment | undefined {
  return unit?.areaEstimate === undefined
    ? valuation.segments.get(propertyType)
    : valuation.lotSegments?.get(propertyType);
}

/** Las unidades con superficie publicada: las que comparan y enseñan. */
export function measuredUnits(
  valuation: Pick<ListingValuationReading, "units">,
): readonly AvmUnit[] {
  return [...new Set(valuation.units.values())].filter(
    (unit) => unit.areaEstimate === undefined,
  );
}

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

type ValuationInput = {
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
};

/** Los tipos de vivienda cuyo alquiler se modela junto. */
const RENTS: ReadonlySet<PropertyType> = new Set(["apartment", "house", "ph"]);

export function readListingValuation(
  input: ValuationInput,
): ListingValuationReading {
  const { market } = input;
  const excluded: Record<ExclusionReason, number> = {
    not_for_sale: 0,
    not_active: 0,
    no_price: 0,
    no_area: 0,
    fx_unavailable: 0,
  };
  const byType = new Map<PropertyType, AvmUnit[]>();
  const windows = new Map<PropertyType, Window>();
  const rentals: AvmUnit[] = [];
  const furnished: AvmUnit[] = [];
  const kinds = new Map<string, RentalKind>();
  const excludedRentals = new Map<string, RentalExclusion>();
  let rentalWindow: Window | undefined;
  const unitOfListing = new Map<string, AvmUnit>();
  const excludedUnits = new Map<string, ExclusionReason>();
  const unsized = new Map<string, UnsizedUnit>();
  const byLot = new Map<string, LotSubject>();
  const exclude = (unitKey: string, reason: ExclusionReason) => {
    excluded[reason] += 1;
    excludedUnits.set(unitKey, reason);
  };

  for (const [unitKey, members] of market.units.members) {
    const history = market.histories.get(unitKey)!;
    const { operation, propertyType } = market.listings
      .get(members[0])!
      .revisions.at(-1)!.facts;
    if (operation !== "sale") {
      exclude(unitKey, "not_for_sale");
      if (operation !== "rent" || !RENTS.has(propertyType)) continue;
      const rental = unitOf(members, history, input);
      if (typeof rental === "string") continue;
      const kind = rentalKindOf(
        members
          .map((key) => market.listings.get(key)!)
          .filter(({ revisions }) => revisions.at(-1)!.status === "active"),
      );
      const exclusion =
        kind === "temporary"
          ? kind
          : implausibleRent({
              monthlyUsd: rental.priceUsd,
              areaM2: rental.areaM2,
            });
      if (exclusion !== null) {
        excludedRentals.set(rental.key, exclusion);
        continue;
      }
      kinds.set(rental.key, kind);
      if (kind === "furnished") {
        furnished.push({ ...rental, landAreaM2: null });
        continue;
      }
      rentals.push({ ...rental, landAreaM2: null });
      rentalWindow = widen(rentalWindow, history);
      continue;
    }
    const unit = unitOf(members, history, input);
    if (typeof unit === "string") {
      if (unit === "no_area") {
        const subject = LOT_VALUED.has(propertyType)
          ? lotSubjectOf(members, history, input)
          : null;
        if (subject !== null) {
          byLot.set(unitKey, subject);
          continue;
        }
        unsized.set(unitKey, unsizedOf(members, history, input));
      }
      exclude(unitKey, unit);
      continue;
    }
    for (const member of members) unitOfListing.set(member, unit);
    const list = byType.get(unit.propertyType);
    if (list === undefined) byType.set(unit.propertyType, [unit]);
    else list.push(unit);
    windows.set(
      unit.propertyType,
      widen(windows.get(unit.propertyType), history),
    );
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
  const lotSegments = new Map<PropertyType, AvmSegment>();
  for (const propertyType of LOT_VALUED) {
    const subjects = [...byLot].filter(
      ([, subject]) => subject.propertyType === propertyType,
    );
    if (subjects.length === 0) continue;
    const valued = valueByLot({
      propertyType,
      measured: byType.get(propertyType) ?? [],
      subjects: subjects.map(([, subject]) => subject),
      covered: segments.get(propertyType),
      window: subjects.reduce<Window | undefined>(
        (own, [unitKey]) => widen(own, market.histories.get(unitKey)!),
        windows.get(propertyType),
      )!,
      neighbors: input.neighbors,
    });
    if (valued !== null) lotSegments.set(propertyType, valued.segment);
    const estimated = new Map(valued?.units.map((unit) => [unit.key, unit]));
    for (const [unitKey, subject] of subjects) {
      const members = market.units.members.get(unitKey)!;
      const unit = estimated.get(subject.key);
      if (unit === undefined) {
        exclude(unitKey, "no_area");
        unsized.set(
          unitKey,
          unsizedOf(members, market.histories.get(unitKey)!, input),
        );
      } else for (const member of members) unitOfListing.set(member, unit);
    }
  }
  return {
    version: LISTING_VALUATION_VERSION,
    segments,
    lotSegments,
    units: unitOfListing,
    excluded,
    excludedUnits,
    unsized,
    rentals: {
      units: rentals,
      furnished,
      kinds,
      excluded: excludedRentals,
      segment:
        rentalWindow === undefined
          ? null
          : readSegment({
              propertyType: "apartment",
              units: rentals,
              window: rentalWindow,
              neighbors: input.neighbors,
            }),
    },
  };
}

type Window = { readonly from: string; readonly to: string };

function widen(window: Window | undefined, history: UnitHistory): Window {
  return {
    from:
      window === undefined || history.firstSeenAt < window.from
        ? history.firstSeenAt
        : window.from,
    to:
      window === undefined || history.lastSeenAt > window.to
        ? history.lastSeenAt
        : window.to,
  };
}

/** El aviso que pide el precio vigente: el activo más barato en su moneda. */
function askingOf(
  members: readonly string[],
  price: { readonly amount: string; readonly currency: string },
  market: ListingMarketReading,
): { readonly key: string; readonly latest: ListingRevision } {
  return members
    .map((key) => ({
      key,
      latest: market.listings.get(key)!.revisions.at(-1)!,
    }))
    .find(
      ({ latest }) =>
        latest.status === "active" &&
        latest.facts.priceAmount === price.amount &&
        latest.facts.priceCurrency === price.currency,
    )!;
}

/** El precio en dólares al cambio de su día, o `null` sin cambio cercano. */
function usdOf(
  price: { readonly amount: string; readonly currency: string },
  observedAt: string,
  rates: readonly UsdArsRate[],
): number | null {
  const amount = Number(price.amount);
  if (price.currency !== "ARS") return amount;
  const rate = rateOn(rates, observedAt.slice(0, 10));
  return rate === null ? null : amount / rate.arsPerUsd;
}

/** Lo que se sabe de una casa con precio y sin superficie. */
function unsizedOf(
  members: readonly string[],
  history: UnitHistory,
  input: ValuationInput,
): UnsizedUnit {
  const price = history.currentPrice!;
  const { key, latest } = askingOf(members, price, input.market);
  const priceUsd = usdOf(price, latest.observedAt, input.rates);
  return {
    key,
    propertyType: latest.facts.propertyType,
    priceUsd: priceUsd === null ? null : Math.round(priceUsd),
    bedrooms: latest.facts.bedrooms,
    barrio: input.locations.get(key)?.barrio?.barrioKey ?? null,
    detailSeen: latest.detailSeen,
  };
}

/** Una casa sin metros cubiertos con lote y precio; `null` si le falta algo. */
function lotSubjectOf(
  members: readonly string[],
  history: UnitHistory,
  input: ValuationInput,
): LotSubject | null {
  const price = history.currentPrice!;
  const { key, latest } = askingOf(members, price, input.market);
  const priceUsd = usdOf(price, latest.observedAt, input.rates);
  if (priceUsd === null || !(Number(latest.facts.landAreaM2) > 0)) return null;
  return traitsOf(key, latest, priceUsd, input);
}

/** La unidad que entra al modelo, o por qué no entra. */
function unitOf(
  members: readonly string[],
  history: UnitHistory,
  input: ValuationInput,
): AvmUnit | Exclude<ExclusionReason, "not_for_sale"> {
  const { market } = input;
  if (
    !members.some(
      (key) => market.listings.get(key)!.revisions.at(-1)!.status === "active",
    )
  )
    return "not_active";
  const price = history.currentPrice;
  if (price === null || PLACEHOLDER_PRICE.test(price.amount)) return "no_price";
  const asking = askingOf(members, price, market);
  const { latest } = asking;
  const { facts } = latest;
  const basis = SURFACE_BASIS[facts.propertyType];
  const area = Number(
    basis === "covered"
      ? facts.coveredAreaM2
      : basis === "land"
        ? facts.landAreaM2
        : (facts.totalAreaM2 ?? facts.coveredAreaM2),
  );
  if (!(area > 0)) return "no_area";
  const priceUsd = usdOf(price, latest.observedAt, input.rates);
  if (priceUsd === null) return "fx_unavailable";
  return {
    ...traitsOf(asking.key, latest, priceUsd, input),
    usdPerM2: priceUsd / area,
    areaM2: area,
  };
}

/** Lo que el modelo lee de un aviso, menos la superficie que lo mide. */
function traitsOf(
  key: string,
  latest: ListingRevision,
  priceUsd: number,
  input: ValuationInput,
): LotSubject {
  const { facts } = latest;
  const location = input.locations.get(key);
  const point = location?.point ?? null;
  return {
    key,
    propertyType: facts.propertyType,
    priceUsd,
    landAreaM2:
      facts.landAreaM2 === null || SURFACE_BASIS[facts.propertyType] === "land"
        ? null
        : Number(facts.landAreaM2),
    rooms: facts.rooms,
    bedrooms: facts.bedrooms,
    bathrooms: facts.bathrooms,
    parkingSpaces: facts.parkingSpaces,
    ageYears: facts.ageYears,
    floor: facts.floor,
    amenities: facts.amenities,
    condition: facts.condition,
    legalFlags: facts.legalFlags,
    detailSeen: latest.detailSeen,
    barrio: location?.barrio?.barrioKey ?? null,
    landValue:
      point === null ? null : (input.landValues?.get(pointKey(point)) ?? null),
    month: latest.observedAt.slice(0, 7),
    // Un pin que la lectura descartó por el barrio declarado no ubica.
    latitude:
      point?.latitude ??
      (facts.latitude === null || location?.barrioBasis === "declared"
        ? null
        : Number(facts.latitude)),
    longitude:
      point?.longitude ??
      (facts.longitude === null || location?.barrioBasis === "declared"
        ? null
        : Number(facts.longitude)),
  };
}

/**
 * Los pares de la zona de un aviso, como los lee la lista; `null` si no entra al
 * modelo o su segmento no publica banda.
 */
export function zonePairsOf(
  reading: ListingValuationReading,
  listingKey: string,
  neighbors?: BarrioNeighbors,
): ZonePairs | null {
  const subject = reading.units.get(listingKey);
  if (subject === undefined) return null;
  const segment = segmentOf(reading, subject.propertyType, subject);
  if (segment?.status !== "published") return null;
  return zonePairsReader(measuredUnits(reading), neighbors)(
    subject,
    segment.units.get(subject.key)!.bandTotal.p50,
  );
}

/** Los comparables de un aviso, dentro de su segmento. */
export function comparablesOf(
  reading: ListingValuationReading,
  listingKey: string,
): readonly Comparable[] {
  const subject = reading.units.get(listingKey);
  if (subject === undefined) return [];
  const peers = measuredUnits(reading).filter(
    (unit) => unit.propertyType === subject.propertyType,
  );
  return nearestComparables(subject, peers);
}
