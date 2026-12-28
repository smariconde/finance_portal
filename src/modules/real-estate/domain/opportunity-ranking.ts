import type {
  AreaEstimate,
  AvmBand,
  AvmUnit,
  AvmUnitReading,
  BarrioNeighbors,
} from "./avm-comparable";
import type {
  BestUse,
  BestUseKind,
  IndexBestUse,
  LeanBestUse,
} from "./best-use";
import {
  isCandidate,
  listingVerdict,
  LISTING_VERDICTS,
  type ListingVerdict,
  type Verdict,
} from "./best-use-verdict";
import type {
  LandValuePlausibility,
  MarketLandRatio,
} from "./land-value-plausibility";
import type { PropertyType, RealEstatePortal } from "./listing-capture";
import type { SurfaceState } from "./listing-confidence";
import type { PriceCut, Staleness, UnitHistory } from "./listing-price-history";
import {
  assessListing,
  needsReview,
  QUALITY_REASONS,
  type ListingQuality,
  type QualityReason,
} from "./listing-quality";
import {
  pendingDetailReader,
  type PendingDetail,
  type UnsizedUnit,
} from "./pending-details";
import { CLEAN_TITLE, titleMarks, type TitleMarks } from "./listing-title";
import {
  locationTierOf,
  locationTierRank,
  type LocationTier,
  type LocationTierCuts,
} from "./location-tier";
import { zonePairsReader, type ZonePairs } from "./zone-pairs";

/**
 * Las oportunidades de `/inmuebles` (`opportunity-ranking-1.0.0`, `F13-11`,
 * ADR 0089 Decisión 11). Ordena, no recomienda: dice dónde cae lo que pide
 * cada casa en su banda de `avm-comparable-1.0.0` y qué le pasó en el
 * mercado; nunca dice «comprar» ni «barato».
 *
 * - **Orden.** Las unidades con banda, por su percentil ascendente (debajo del
 *   p25 primero); empates por clave. Una unidad sin banda no se ordena y dice
 *   por qué: el motivo de `listing-valuation-1.0.0` o
 *   `comparable_band_unavailable` con cuántas unidades le faltan al segmento.
 * - **Zona.** El precio en dólares enteros contra la banda total: debajo del
 *   p25, p25–p50, p50–p75 o arriba del p75.
 * - **Alertas**, cada una con su cifra: baja de precio (cuántas y la baja
 *   acumulada), estancado (días publicado contra el p75 de su segmento, sólo
 *   cuando `staleness` lo puede decir), nuevo debajo del p25 (primer avistaje
 *   en los últimos siete días y no en el primer día del barrido, que vio lo
 *   que ya estaba) y republicación.
 * - **Desde la visita** (ADR 0079): una unidad vista por primera vez después
 *   de la línea de base, o con una baja después de ella. Sin línea de base
 *   —la primera sesión— no se marca nada.
 * - **Lejos de la banda.** Un precio menor que la mitad del p25 se marca
 *   (`farBelowBand`): en el primer barrido son terrenos a 3 USD/m² o casas a
 *   un quinto de su banda, que suelen ser un error del aviso (pesos marcados
 *   como dólares, otro inmueble). La marca dice el hecho, no la causa.
 * - **Barrio.** USD/m² contra la mediana de las **otras** unidades valuadas
 *   del mismo tipo y barrio, con al menos tres. Desde `1.1.0` (`F13-14`), con
 *   menos se compara con la **zona** —el barrio y los que lo tocan
 *   (`barrio-adjacency-1.0.0`)— y se dice cuál; si tampoco alcanza,
 *   `barrio_too_small` con su `n`, y sin barrio `no_barrio`. Nunca la ciudad.
 *
 * Desde `1.2.0` (`F13-15`) un precio lejos de la banda queda **fuera** de la
 * lista y de sus conteos salvo que se pida (`includeFarBelow`), como ya hacían
 * los casos: con el modelo por ubicación, 15 de los 15 primeros eran avisos
 * a revisar (pesos cargados como dólares, terrenos a 3 USD/m²) y tapaban el
 * resto. Se cuentan (`hiddenFarBelow`).
 *
 * Desde `1.3.0` (`F13-16`) «nuevo» es un alta acotada a siete días por el
 * número del portal (`listing-age-1.0.0`), no un primer avistaje: con la
 * rotación profunda, un aviso de años que el barrido veía por primera vez
 * salía como nuevo. Los días publicados son «al menos» salvo que el alta
 * esté acotada por los dos lados al mismo día.
 *
 * Desde `1.4.0` (`F13-20`, owner 2026-12-03 con la tabla) el orden es el
 * **margen del mejor uso** (`best-use-1.1.0`): primero las unidades con un
 * negocio calculado, de mayor a menor margen sobre el precio; después las que
 * no tienen ninguno, por su percentil como antes. El percentil queda como
 * contexto en la fila. Medido sobre 1.179 unidades de Production: de los 50
 * primeros por percentil, 10 siguen entre los 50 primeros por margen.
 *
 * Desde `1.5.0` (`F13-31`) cada unidad lleva su **última baja** entera (de
 * cuánto a cuánto y cuándo), «nuevo» deja de pedir un precio bajo el p25 —el
 * veredicto ya ordena—, la lista se puede leer con **un solo negocio**
 * (`business`: cada casa con ése, sin las que no lo tienen) y ordenar por
 * cualquiera de sus cifras (`OPPORTUNITY_SORT_KEYS`, lo que falta va último).
 *
 * Desde `1.6.0` (`F13-32`) la lista se lee de dos maneras (`reading`):
 * **negocios**, por su margen, o **renta**, con las casas que se pueden alquilar
 * por lo que rinden al año. Alquilar ya no compite con los negocios
 * (`best-use-2.0.0`).
 *
 * Desde `1.7.0` (`F15-01`) cada unidad lleva su **calidad**
 * (`listing-quality-1.0.0`): con algún motivo —lejos de la banda, percentil
 * ≤ 5 sin ficha, superficies que se contradicen o un precio debajo de su
 * tierra (`land-value-plausibility-1.0.0`)— su veredicto es **«Revisar»**,
 * va después de todo lo demás y queda fuera de la lista y de sus conteos
 * salvo que se pida (`includeReview`, como antes `includeFarBelow`). También
 * lleva el **título** (`listing-title-1.0.0`), el veredicto con la **obra
 * completa** cuando no publica estado (`ifFullWorks`) y el **tercil de su
 * ubicación** (`location-tier-1.0.0`), por el que se filtra y ordena.
 *
 * Desde `1.8.0` (`F15-17`) cada casa con banda lleva los **pares de su zona**
 * (`zone-pairs-1.0.0`) al lado del p50: no mueven el orden ni el veredicto.
 *
 * Desde `1.9.0` (`F15-21`) la lista lleva los **rasgos** de cada casa por los
 * que se filtra (`ListingTraits`: portales, dueño directo, dormitorios,
 * superficie y desde cuándo pasa) y sus **novedades** de los últimos siete días
 * (`recentMarks`): empezó a pasar, bajó o se la vio por primera vez. Antes
 * «nuevo» pedía el alta acotada por el número del portal, que La Voz no
 * publica, así que ninguna casa suya era novedad: «apareció» dice sólo que el
 * barrido no la había visto, nunca que se publicó ese día. El foco de bajas
 * cuenta las de la semana; las anteriores se ven ordenando.
 *
 * Desde `1.10.0` (`F15-22`) una casa a la que sólo le falta la ficha
 * (`pending-details-1.0.0`) no está en «Revisar»: se cuenta y se lista aparte
 * (`detail_pending`), ordenada por lo que pide contra las parecidas.
 *
 * Desde `1.11.0` (`F15-24`) una casa que publica su lote y no sus metros
 * cubiertos tiene banda, percentil y negocios como las demás, con los metros
 * estimados a la vista (`areaEstimate`): no espera ninguna ficha.
 *
 * Medido el 2026-11-30 sobre 727 avisos de Production con tres días de
 * barrido: 655 unidades con banda, 164 debajo del p25 (18 con menos de la
 * mitad), 43 nuevas bajo p25, 0 bajas y 0 republicaciones todavía,
 * estancado sin decidir (`coverage_too_short`); la mediana del barrio con
 * tres pares alcanza a 321 de las 655.
 */
export const OPPORTUNITY_RANKING_VERSION = "opportunity-ranking-1.11.0";

export const OPPORTUNITY_PARAMETERS = {
  newWithinDays: 7,
  /** Días que una novedad sigue siéndolo. */
  recentDays: 7,
  barrioMinUnits: 3,
  /** Fracción del p25 debajo de la cual el precio se marca lejos de la banda. */
  farBelowFraction: 0.5,
} as const;

export type UnrankedReason =
  | "not_for_sale"
  | "not_active"
  | "no_price"
  | "no_area"
  | "fx_unavailable"
  | "comparable_band_unavailable";

/** Lo que dice el aviso más allá de su banda (`F15-01`). */
export type CandidateSignals = {
  /** `listing-confidence-1.0.0`: cierran, se contradicen o falta la que valúa. */
  readonly surfaces: SurfaceState;
  /** `purchased-object-1.0.0`: se compra la parcela entera. */
  readonly wholeParcel: boolean;
  /**
   * El veredicto del mejor uso con la obra completa, sólo cuando el aviso no
   * publica estado y ninguna visita eligió el alcance; si no, `null`.
   */
  readonly ifFullWorks: Verdict | null;
};

const NO_SIGNALS: CandidateSignals = {
  surfaces: "coherent",
  wholeParcel: false,
  ifFullWorks: null,
};

export type OpportunityCandidate = {
  /** El aviso que representa a la unidad (`portal.id`). */
  readonly key: string;
  readonly unitKey: string;
  readonly history: UnitHistory;
  readonly staleness: Staleness;
  /** El mejor uso de la unidad (`F13-20`); sin él, sólo el percentil ordena. */
  readonly bestUse?: BestUse;
  readonly signals?: CandidateSignals;
  readonly valuation:
    | {
        readonly status: "ranked";
        readonly unit: AvmUnit;
        readonly reading: AvmUnitReading;
      }
    | {
        readonly status: "band_unavailable";
        readonly unit: AvmUnit;
        readonly missingUnits: number;
      }
    | {
        readonly status: "excluded";
        readonly reason: Exclude<UnrankedReason, "comparable_band_unavailable">;
        /** Lo que se sabe de ella si le falta la superficie. */
        readonly unsized?: UnsizedUnit;
      };
};

export type BandZone = "below_p25" | "p25_p50" | "p50_p75" | "above_p75";

export type OpportunityAlert =
  | { readonly kind: "price_cut"; readonly cut: PriceCut }
  | {
      readonly kind: "stale";
      readonly daysListed: number;
      readonly p75Days: number;
    }
  | { readonly kind: "new"; readonly firstSeenAt: string }
  | { readonly kind: "relist"; readonly count: number };

export type AlertKind = OpportunityAlert["kind"];

export type SinceVisitMark = "new" | "appeared" | "price_cut" | "passing";

/** Lo que cambió en una casa en los últimos `recentDays` días, con su fecha. */
export type RecentMark = {
  readonly kind: "passing" | "price_cut" | "appeared";
  readonly at: string;
};

/** Por lo que se filtra una casa además de su lectura (`F15-21`). */
export type ListingTraits = {
  /** Dónde sigue publicada. */
  readonly portals: readonly RealEstatePortal[];
  readonly ownerDirect: boolean;
  readonly bedrooms: number | null;
  /** La superficie de su USD/m²; `null` sin valuar. */
  readonly areaM2: number | null;
  /** Desde qué corrida pasa, o `null`. */
  readonly passingSince: string | null;
};

export type BarrioComparison =
  | {
      readonly status: "compared";
      /** El barrio solo, o el barrio y sus vecinos. */
      readonly scope: "barrio" | "zone";
      readonly medianUsdPerM2: number;
      readonly n: number;
      /** `usdPerM2 / mediana − 1`. */
      readonly gap: number;
    }
  | { readonly status: "no_barrio" }
  | { readonly status: "barrio_too_small"; readonly n: number };

type OpportunityBase = {
  readonly key: string;
  readonly unitKey: string;
  readonly propertyType: PropertyType;
  readonly firstSeenAt: string;
  readonly daysListed: number;
  /** Días publicados como mucho, o `null` sin cota del alta. */
  readonly daysListedAtMost: number | null;
  /** La última baja, o `null` sin bajas. */
  readonly lastPriceCut: PriceCut | null;
  readonly alerts: readonly OpportunityAlert[];
  readonly sinceVisit: readonly SinceVisitMark[];
  /** `null` cuando no se calculó (la lectura no trajo los casos). */
  readonly bestUse: LeanBestUse | null;
  /** Con algún motivo, el veredicto es «Revisar» (`listing-quality-1.0.0`). */
  readonly quality: ListingQuality;
  readonly landPlausibility: LandValuePlausibility;
  readonly title: TitleMarks;
  /** El veredicto con la obra completa, si el estado no se publica. */
  readonly ifFullWorks: Verdict | null;
  /** El tercil de su valor de la tierra entre los puntos guardados. */
  readonly locationTier: LocationTier | null;
};

export type RankedOpportunity = OpportunityBase & {
  readonly status: "ranked";
  readonly barrio: string | null;
  /** Dólares enteros. */
  readonly priceUsd: number;
  readonly usdPerM2: number;
  readonly areaM2: number;
  /** Los metros se estimaron por el lote (`lot-valuation-1.0.0`). */
  readonly areaEstimate?: AreaEstimate;
  readonly band: AvmBand;
  readonly bandPerM2: AvmBand;
  readonly percentile: number;
  readonly zone: BandZone;
  /** Pide menos de la mitad del p25. */
  readonly farBelowBand: boolean;
  readonly barrioComparison: BarrioComparison;
  /** Ausente en una corrida anterior a `1.8.0`. */
  readonly zonePairs?: ZonePairs;
};

export type UnrankedOpportunity = OpportunityBase & {
  readonly status: "unranked";
  readonly reason: UnrankedReason;
  /** Unidades que le faltan al segmento para publicar banda. */
  readonly missingUnits: number | null;
  readonly barrio: string | null;
  readonly priceUsd: number | null;
  /** Sólo le falta la ficha: contra qué se ordena (`pending-details-1.0.0`). */
  readonly pendingDetail?: PendingDetail;
};

export type Opportunity = RankedOpportunity | UnrankedOpportunity;

/**
 * Lo que el veredicto, el filtro, los conteos, el orden y «desde tu visita»
 * leen de una casa (`F15-03`): el índice que la corrida guarda comprimido. Una
 * `Opportunity` completa también lo cumple, así que hay una sola lógica.
 */
type IndexedBase = Pick<
  OpportunityBase,
  | "key"
  | "unitKey"
  | "propertyType"
  | "firstSeenAt"
  | "daysListed"
  | "daysListedAtMost"
  | "lastPriceCut"
  | "sinceVisit"
  | "locationTier"
> & {
  readonly alerts: readonly Pick<OpportunityAlert, "kind">[];
  readonly bestUse: IndexBestUse | null;
  readonly quality: Pick<ListingQuality, "reasons">;
  /** Ausentes en una lectura que no viene de una corrida. */
  readonly traits?: ListingTraits;
  readonly recent?: readonly RecentMark[];
};

export type IndexedRanked = IndexedBase & {
  readonly status: "ranked";
  readonly barrio: string | null;
  readonly priceUsd: number;
  readonly usdPerM2: number;
  readonly band: Pick<AvmBand, "p50">;
};

export type IndexedUnranked = IndexedBase & {
  readonly status: "unranked";
  readonly barrio: string | null;
  readonly priceUsd: number | null;
  readonly pendingDetail?: PendingDetail;
};

export type IndexedOpportunity = IndexedRanked | IndexedUnranked;

/** Lo que el filtro lee de una lectura, completa o del índice. */
export type IndexedReading<
  R extends IndexedRanked = IndexedRanked,
  U extends IndexedUnranked = IndexedUnranked,
> = {
  readonly ranked: readonly R[];
  readonly unranked: readonly U[];
};

export type OpportunityReading = {
  readonly version: typeof OPPORTUNITY_RANKING_VERSION;
  readonly baseline: string | null;
  readonly ranked: readonly RankedOpportunity[];
  readonly unranked: readonly UnrankedOpportunity[];
  /** Por qué ningún aviso puede estar estancado todavía, o `null`. */
  readonly staleGap: "coverage_too_short" | "segment_too_small" | null;
};

export function bandZone(priceUsd: number, band: AvmBand): BandZone {
  if (priceUsd < band.p25) return "below_p25";
  if (priceUsd <= band.p50) return "p25_p50";
  if (priceUsd <= band.p75) return "p50_p75";
  return "above_p75";
}

function median(sorted: readonly number[]): number {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * USD/m² contra la mediana de las otras unidades del mismo tipo y barrio; con
 * menos de tres, del barrio y sus vecinos.
 */
export function barrioComparison(
  subject: AvmUnit,
  units: readonly AvmUnit[],
  neighbors?: BarrioNeighbors,
): BarrioComparison {
  if (subject.barrio === null) return { status: "no_barrio" };
  const peersIn = (barrios: ReadonlySet<string>) =>
    units
      .filter(
        (unit) =>
          unit.key !== subject.key &&
          unit.propertyType === subject.propertyType &&
          unit.barrio !== null &&
          barrios.has(unit.barrio),
      )
      .map((unit) => unit.usdPerM2)
      .sort((a, b) => a - b);
  const compared = (
    scope: "barrio" | "zone",
    values: readonly number[],
  ): BarrioComparison => {
    const value = median(values);
    return {
      status: "compared",
      scope,
      medianUsdPerM2: Math.round(value),
      n: values.length,
      gap: subject.usdPerM2 / value - 1,
    };
  };
  const own = peersIn(new Set([subject.barrio]));
  if (own.length >= OPPORTUNITY_PARAMETERS.barrioMinUnits)
    return compared("barrio", own);
  const zone = peersIn(
    new Set([subject.barrio, ...(neighbors?.get(subject.barrio) ?? [])]),
  );
  if (
    zone.length >= OPPORTUNITY_PARAMETERS.barrioMinUnits &&
    zone.length > own.length
  )
    return compared("zone", zone);
  return { status: "barrio_too_small", n: own.length };
}

/**
 * «Nuevo» sólo con el alta acotada (`F13-16`): como mucho
 * `newWithinDays` días publicado. Un aviso viejo que el barrido encontró por
 * primera vez en una página profunda no tiene cota inferior y no es nuevo.
 */
function isNew(history: Pick<UnitHistory, "daysListedAtMost">): boolean {
  return (
    history.daysListedAtMost !== null &&
    history.daysListedAtMost <= OPPORTUNITY_PARAMETERS.newWithinDays
  );
}

function sinceVisitOf(
  history: UnitHistory,
  baseline: string | null,
): SinceVisitMark[] {
  return sinceVisitMarks(history, baseline);
}

/**
 * Lo que llegó desde la visita anterior del owner, con lo que guarda una fila:
 * el alta, su cota y la última baja. La corrida de evaluación (`F15-03`) no
 * conoce la visita, así que la lista lo calcula al leer.
 */
export function sinceVisitMarks(
  item: Pick<UnitHistory, "firstSeenAt" | "daysListedAtMost" | "lastPriceCut">,
  baseline: string | null,
  passingSince: string | null = null,
): SinceVisitMark[] {
  if (baseline === null) return [];
  const at = Date.parse(baseline);
  const marks: SinceVisitMark[] = [];
  if (Date.parse(item.firstSeenAt) > at)
    marks.push(isNew(item) ? "new" : "appeared");
  if (item.lastPriceCut !== null && Date.parse(item.lastPriceCut.at) > at)
    marks.push("price_cut");
  if (passingSince !== null && Date.parse(passingSince) > at)
    marks.push("passing");
  return marks;
}

const DAY_MS = 86_400_000;

/**
 * Las novedades de una casa en los últimos `recentDays` días, la más importante
 * primero: empezó a pasar, bajó, apareció. `sweptFrom` es cuándo se empezó a
 * barrer su portal: lo que vio ese primer día ya estaba.
 */
export function recentMarks(
  item: Pick<UnitHistory, "firstSeenAt" | "lastPriceCut"> & {
    readonly passingSince: string | null;
  },
  now: string,
  sweptFrom: string | null,
): RecentMark[] {
  const since = Date.parse(now) - OPPORTUNITY_PARAMETERS.recentDays * DAY_MS;
  const recent = (at: string) => Date.parse(at) >= since;
  const marks: RecentMark[] = [];
  if (item.passingSince !== null && recent(item.passingSince))
    marks.push({ kind: "passing", at: item.passingSince });
  if (item.lastPriceCut !== null && recent(item.lastPriceCut.at))
    marks.push({ kind: "price_cut", at: item.lastPriceCut.at });
  if (
    recent(item.firstSeenAt) &&
    (sweptFrom === null ||
      Date.parse(item.firstSeenAt) >= Date.parse(sweptFrom) + DAY_MS)
  )
    marks.push({ kind: "appeared", at: item.firstSeenAt });
  return marks;
}

/** El instante de la última novedad, o `null` sin ninguna. */
export function latestRecent(item: Pick<IndexedBase, "recent">): number | null {
  return item.recent === undefined || item.recent.length === 0
    ? null
    : Math.max(...item.recent.map((mark) => Date.parse(mark.at)));
}

type Measures = {
  readonly percentile: number | null;
  readonly farBelowBand: boolean;
  readonly unit: AvmUnit | null;
};

function baseOf(
  candidate: OpportunityCandidate,
  input: {
    readonly now: string;
    readonly baseline: string | null;
    readonly landRatio: MarketLandRatio;
    readonly tierCuts: LocationTierCuts;
  },
  measures: Measures,
): OpportunityBase {
  const { history, staleness } = candidate;
  const alerts: OpportunityAlert[] = [];
  if (history.lastPriceCut !== null)
    alerts.push({ kind: "price_cut", cut: history.lastPriceCut });
  if (staleness.stale === true)
    alerts.push({
      kind: "stale",
      daysListed: history.daysListed,
      p75Days: staleness.p75Days,
    });
  if (isNew(history))
    alerts.push({ kind: "new", firstSeenAt: history.firstSeenAt });
  if (history.relistCount > 0)
    alerts.push({ kind: "relist", count: history.relistCount });
  const signals = candidate.signals ?? NO_SIGNALS;
  const { unit } = measures;
  const { quality, landPlausibility } = assessListing({
    farBelowBand: measures.farBelowBand,
    percentile: measures.percentile,
    detailSeen: unit?.detailSeen ?? false,
    surfaces: signals.surfaces,
    wholeParcel: signals.wholeParcel,
    unit,
    landRatio: input.landRatio,
  });
  return {
    key: candidate.key,
    unitKey: candidate.unitKey,
    propertyType: history.propertyType,
    firstSeenAt: history.firstSeenAt,
    daysListed: history.daysListed,
    daysListedAtMost: history.daysListedAtMost,
    lastPriceCut: history.lastPriceCut,
    alerts,
    sinceVisit: sinceVisitOf(history, input.baseline),
    bestUse: candidate.bestUse ?? null,
    quality,
    landPlausibility,
    title: unit === null ? CLEAN_TITLE : titleMarks(unit.legalFlags),
    ifFullWorks: signals.ifFullWorks,
    locationTier: locationTierOf(unit?.landValue ?? null, input.tierCuts),
  };
}

/** El veredicto de una casa en la lista: «Revisar» antes que el negocio. */
export function opportunityVerdict(
  item: Pick<IndexedBase, "bestUse" | "quality">,
): ListingVerdict {
  return listingVerdict(item.bestUse, item.quality);
}

/** Lo que se puede creer primero; «Revisar» después. */
function compareReview(
  a: Pick<IndexedBase, "quality">,
  b: Pick<IndexedBase, "quality">,
): number {
  return Number(needsReview(a.quality)) - Number(needsReview(b.quality));
}

/** El margen del mejor uso, de mayor a menor; sin negocio, después. */
function compareMargin(
  a: Pick<IndexedBase, "bestUse">,
  b: Pick<IndexedBase, "bestUse">,
): number {
  const left = a.bestUse?.best?.margin ?? null;
  const right = b.bestUse?.best?.margin ?? null;
  if (left === null || right === null)
    return left === right ? 0 : left === null ? 1 : -1;
  return right - left;
}

export function rankOpportunities(input: {
  readonly candidates: readonly OpportunityCandidate[];
  readonly now: string;
  /** La última vista de la sesión anterior (`surface-visit-1.0.0`), o `null`. */
  readonly baseline: string | null;
  /** Los barrios que se tocan, para comparar con la zona. */
  readonly neighbors?: BarrioNeighbors;
  /** La relación mercado/VUT de los terrenos (`land-value-plausibility`). */
  readonly landRatio?: MarketLandRatio;
  /** Los terciles del valor de la tierra (`location-tier-1.0.0`). */
  readonly tierCuts?: LocationTierCuts;
}): OpportunityReading {
  const context = {
    now: input.now,
    baseline: input.baseline,
    landRatio: input.landRatio ?? ({ status: "insufficient", n: 0 } as const),
    tierCuts: input.tierCuts ?? ({ status: "insufficient", n: 0 } as const),
  };
  const valued = input.candidates.flatMap((candidate) =>
    candidate.valuation.status === "excluded" ? [] : [candidate.valuation.unit],
  );
  // Unos metros estimados no comparan a nadie; su precio sí.
  const measured = valued.filter((unit) => unit.areaEstimate === undefined);
  const zonePairs = zonePairsReader(measured, input.neighbors);
  const pendingDetail = pendingDetailReader(valued, input.neighbors);
  const ranked: RankedOpportunity[] = [];
  const unranked: UnrankedOpportunity[] = [];
  let staleGap: OpportunityReading["staleGap"] = null;
  let anyStaleDecided = false;

  for (const candidate of input.candidates) {
    const { valuation, staleness } = candidate;
    if (staleness.stale === null) staleGap ??= staleness.reason;
    else anyStaleDecided = true;

    if (valuation.status === "ranked") {
      const { unit, reading } = valuation;
      const priceUsd = Math.round(unit.priceUsd);
      const zone = bandZone(priceUsd, reading.bandTotal);
      const farBelowBand =
        priceUsd <
        reading.bandTotal.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction;
      ranked.push({
        ...baseOf(candidate, context, {
          percentile: reading.percentile,
          farBelowBand,
          unit,
        }),
        status: "ranked",
        barrio: unit.barrio,
        priceUsd,
        usdPerM2: Math.round(unit.usdPerM2),
        areaM2: unit.areaM2,
        ...(unit.areaEstimate === undefined
          ? {}
          : { areaEstimate: unit.areaEstimate }),
        band: reading.bandTotal,
        bandPerM2: reading.bandPerM2,
        percentile: reading.percentile,
        zone,
        farBelowBand,
        barrioComparison: barrioComparison(unit, measured, input.neighbors),
        zonePairs: zonePairs(unit, reading.bandTotal.p50),
      });
    } else {
      const unsized =
        valuation.status === "excluded" ? valuation.unsized : undefined;
      unranked.push({
        ...baseOf(candidate, context, {
          percentile: null,
          farBelowBand: false,
          unit: valuation.status === "excluded" ? null : valuation.unit,
        }),
        status: "unranked",
        reason:
          valuation.status === "excluded"
            ? valuation.reason
            : "comparable_band_unavailable",
        missingUnits:
          valuation.status === "band_unavailable"
            ? valuation.missingUnits
            : null,
        barrio:
          valuation.status === "excluded"
            ? (unsized?.barrio ?? null)
            : valuation.unit.barrio,
        priceUsd:
          valuation.status === "excluded"
            ? (unsized?.priceUsd ?? null)
            : Math.round(valuation.unit.priceUsd),
        ...(unsized === undefined || unsized.detailSeen
          ? {}
          : { pendingDetail: pendingDetail(unsized) }),
      });
    }
  }

  ranked.sort(
    (a, b) =>
      compareReview(a, b) ||
      compareMargin(a, b) ||
      a.percentile - b.percentile ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  unranked.sort((a, b) =>
    a.reason !== b.reason
      ? a.reason < b.reason
        ? -1
        : 1
      : a.key < b.key
        ? -1
        : a.key > b.key
          ? 1
          : 0,
  );
  return {
    version: OPPORTUNITY_RANKING_VERSION,
    baseline: input.baseline,
    ranked,
    unranked,
    staleGap: anyStaleDecided ? null : staleGap,
  };
}

// ── Filtros ─────────────────────────────────────────────────────────────────

/** Las dos maneras de leer la lista. */
export const OPPORTUNITY_READINGS = ["business", "rent"] as const;
export type OpportunityReadingKind = (typeof OPPORTUNITY_READINGS)[number];

export type OpportunityFilter = {
  readonly reading: OpportunityReadingKind;
  readonly propertyType: PropertyType | null;
  /** Cualquiera de estos barrios; vacío, todos. */
  readonly barrios: readonly string[];
  readonly portal: RealEstatePortal | null;
  /** Sólo lo que vende su dueño (`listing-features-1.1.0`). */
  readonly ownerDirect: boolean;
  /** Dormitorios como mínimo; lo que no los publica queda afuera. */
  readonly minBedrooms: number | null;
  /** Metros cuadrados: cubiertos, o de terreno en un terreno. */
  readonly minAreaM2: number | null;
  readonly maxAreaM2: number | null;
  /** Dólares; un filtro de precio activo deja afuera lo que no tiene precio. */
  readonly minUsd: number | null;
  readonly maxUsd: number | null;
  /** Sólo este negocio, con su propio margen; `null`: el mejor de cada casa. */
  readonly business: BestUseKind | null;
  /** Sólo las casas de ese tercil de ubicación (`location-tier-1.0.0`). */
  readonly locationTier: LocationTier | null;
  /** `all` no filtra: la vista que abre con lo que decide la usa para todo. */
  readonly focus:
    | "stale"
    | RecentMark["kind"]
    /** Pasa o se negocia, y cambió en la semana. */
    | "attention"
    /** Sólo le falta la ficha; no tiene veredicto. */
    | "detail_pending"
    | `best_use_${ListingVerdict}`
    | "since_visit"
    | "all"
    | null;
};

export const NO_FILTER: OpportunityFilter = {
  reading: "business",
  propertyType: null,
  barrios: [],
  portal: null,
  ownerDirect: false,
  minBedrooms: null,
  minAreaM2: null,
  maxAreaM2: null,
  minUsd: null,
  maxUsd: null,
  business: null,
  locationTier: null,
  focus: null,
};

/**
 * Tipo, barrio (clave) y rango en dólares: el alcance que comparten las
 * tarjetas, la tabla y el mapa (`F13-10`). Un rango de precio deja afuera lo que no
 * tiene precio en dólares; nunca lo cuenta como cero.
 */
function matchesListingScope(
  item: {
    readonly propertyType: PropertyType;
    readonly barrio: string | null;
    readonly priceUsd: number | null;
    readonly locationTier?: LocationTier | null;
    readonly traits?: ListingTraits;
  },
  filter: OpportunityFilter,
): boolean {
  if (filter.propertyType !== null && item.propertyType !== filter.propertyType)
    return false;
  if (
    filter.locationTier !== null &&
    (item.locationTier ?? null) !== filter.locationTier
  )
    return false;
  if (
    filter.barrios.length > 0 &&
    (item.barrio === null || !filter.barrios.includes(item.barrio))
  )
    return false;
  const { traits } = item;
  if (filter.portal !== null && !traits?.portals.includes(filter.portal))
    return false;
  if (filter.ownerDirect && !traits?.ownerDirect) return false;
  // Lo que no publica el dato no lo cumple: nunca cuenta como cero.
  if (
    filter.minBedrooms !== null &&
    (traits?.bedrooms ?? -1) < filter.minBedrooms
  )
    return false;
  if (filter.minAreaM2 !== null || filter.maxAreaM2 !== null) {
    const area = traits?.areaM2 ?? null;
    if (area === null) return false;
    if (filter.minAreaM2 !== null && area < filter.minAreaM2) return false;
    if (filter.maxAreaM2 !== null && area > filter.maxAreaM2) return false;
  }
  if (filter.minUsd !== null || filter.maxUsd !== null) {
    if (item.priceUsd === null) return false;
    if (filter.minUsd !== null && item.priceUsd < filter.minUsd) return false;
    if (filter.maxUsd !== null && item.priceUsd > filter.maxUsd) return false;
  }
  return true;
}

function matchesFocus(
  item: IndexedOpportunity,
  focus: OpportunityFilter["focus"],
): boolean {
  if (focus === null || focus === "all") return true;
  if (focus.startsWith("best_use_"))
    return focus === `best_use_${opportunityVerdict(item)}`;
  if (focus === "since_visit") return item.sinceVisit.length > 0;
  if (focus === "stale")
    return item.alerts.some((alert) => alert.kind === "stale");
  if (focus === "detail_pending") return isDetailPending(item);
  if (focus === "attention") return needsAttention(item);
  return (item.recent ?? []).some((mark) => mark.kind === focus);
}

/** Le falta la ficha: ni se valúa ni está en «Revisar». */
export function isDetailPending(
  item: IndexedOpportunity,
): item is IndexedUnranked & { readonly pendingDetail: PendingDetail } {
  return item.status === "unranked" && item.pendingDetail !== undefined;
}

/** Lo que hay que mirar: pasa o se negocia, y algo cambió en la semana. */
export function needsAttention(
  item: Pick<IndexedBase, "bestUse" | "quality" | "recent">,
): boolean {
  return isCandidate(opportunityVerdict(item)) && latestRecent(item) !== null;
}

/**
 * La misma casa leída con lo que se pide —su renta o un solo negocio—, o `null`
 * si no lo tiene.
 */
function asRead<T extends IndexedOpportunity>(
  item: T,
  { reading, business }: OpportunityFilter,
): T | null {
  if (reading === "business" && business === null) return item;
  const option =
    reading === "rent"
      ? (item.bestUse?.rent ?? null)
      : (item.bestUse?.options.find((use) => use.kind === business) ?? null);
  return item.bestUse === null || option === null
    ? null
    : {
        ...item,
        bestUse: {
          ...item.bestUse,
          best: option,
          second: null,
          options: [option],
        },
      };
}

const present = <T>(item: T | null): item is T => item !== null;

export type OpportunitySummary = {
  /**
   * Por veredicto (`F13-21`), en lo elegido. `review` cuenta lo que está en
   * «Revisar», se muestre o no; sin lo que sólo espera su ficha.
   */
  readonly verdicts: Readonly<Record<ListingVerdict, number>>;
  /** Lo que está en «Revisar», por motivo; una casa cuenta en cada uno. */
  readonly review: Readonly<Record<QualityReason, number>>;
  readonly sinceVisit: number;
  readonly stale: number;
  /** Las novedades de la semana, por tipo. */
  readonly recent: Readonly<Record<RecentMark["kind"], number>>;
  readonly attention: number;
  /** Lo que sólo espera su ficha (`pending-details-1.0.0`). */
  readonly detailPending: number;
};

export function filterOpportunities<
  R extends IndexedRanked,
  U extends IndexedUnranked,
>(
  reading: IndexedReading<R, U>,
  filter: OpportunityFilter,
  options: { readonly includeReview?: boolean } = {},
): {
  readonly ranked: readonly R[];
  readonly unranked: readonly U[];
  /** Conteos dentro de lo elegido, sin el foco. */
  readonly summary: OpportunitySummary;
  /** Lo que está en «Revisar» dentro del alcance y quedó fuera. */
  readonly hiddenReview: number;
} {
  const keep = <T extends IndexedOpportunity>(items: readonly T[]) =>
    items
      .filter((item) => matchesListingScope(item, filter))
      .map((item) => asRead(item, filter))
      .filter(present);
  const inScopeRanked = keep(reading.ranked);
  // Sin superficie no hay negocio ni renta que leer: sólo cuenta el alcance.
  const pending = reading.unranked.filter(
    (item) => isDetailPending(item) && matchesListingScope(item, filter),
  );
  const inScopeUnranked = keep(
    reading.unranked.filter((item) => !isDetailPending(item)),
  );
  const shown = <T extends IndexedOpportunity>(items: readonly T[]) =>
    options.includeReview
      ? items
      : items.filter((item) => !needsReview(item.quality));
  const scopedRanked = shown(inScopeRanked);
  const scopedUnranked = shown(inScopeUnranked);
  const all: IndexedOpportunity[] = [...scopedRanked, ...scopedUnranked];
  const count = (focus: OpportunityFilter["focus"]) =>
    all.filter((item) => matchesFocus(item, focus)).length;
  const verdicts = Object.fromEntries(
    LISTING_VERDICTS.map((verdict) => [verdict, 0]),
  ) as Record<ListingVerdict, number>;
  const review = Object.fromEntries(
    QUALITY_REASONS.map((reason) => [reason, 0]),
  ) as Record<QualityReason, number>;
  const everything: IndexedOpportunity[] = [
    ...inScopeRanked,
    ...inScopeUnranked,
  ];
  for (const item of everything) {
    verdicts[opportunityVerdict(item)] += 1;
    for (const reason of item.quality.reasons) review[reason] += 1;
  }
  return {
    ranked: scopedRanked.filter((item) => matchesFocus(item, filter.focus)),
    unranked:
      filter.focus === "detail_pending"
        ? pending
        : scopedUnranked.filter((item) => matchesFocus(item, filter.focus)),
    summary: {
      verdicts,
      review,
      sinceVisit: count("since_visit"),
      stale: count("stale"),
      recent: {
        passing: count("passing"),
        price_cut: count("price_cut"),
        appeared: count("appeared"),
      },
      attention: count("attention"),
      detailPending: pending.length,
    },
    hiddenReview: everything.length - all.length,
  };
}

// ── Orden ───────────────────────────────────────────────────────────────────

/** Las cifras por las que se ordena la lista, como se escriben en la URL. */
export const OPPORTUNITY_SORT_KEYS = [
  "margen",
  "renta",
  "precio",
  "m2",
  "parecidos",
  "cierra",
  "baja",
  "fecha",
  "dias",
  "ubicacion",
  "novedad",
] as const;
export type OpportunitySortKey = (typeof OPPORTUNITY_SORT_KEYS)[number];

export type OpportunitySort = {
  readonly key: OpportunitySortKey;
  readonly direction: "asc" | "desc";
};

/** Lo que se mira primero de cada cifra: lo que más deja o menos pide. */
export const SORT_FIRST_DIRECTION: Readonly<
  Record<OpportunitySortKey, OpportunitySort["direction"]>
> = {
  margen: "desc",
  renta: "desc",
  precio: "asc",
  m2: "asc",
  parecidos: "asc",
  cierra: "desc",
  baja: "desc",
  fecha: "desc",
  dias: "desc",
  ubicacion: "desc",
  novedad: "desc",
};

/** Lo que pide contra el p50 de su banda: `−0,1` es 10 % abajo. */
export function bandGap(
  item: Pick<IndexedRanked, "priceUsd" | "band">,
): number {
  return item.priceUsd / item.band.p50 - 1;
}

/** Lo que rinde alquilada por año, en el escenario que decide. */
export function rentYieldOfItem(
  item: Pick<IndexedBase, "bestUse">,
): number | null {
  return item.bestUse?.rent?.stress.rentYield ?? null;
}

function sortValue(
  item: IndexedRanked,
  key: OpportunitySortKey,
): number | null {
  switch (key) {
    case "margen":
      return item.bestUse?.best?.margin ?? null;
    case "renta":
      return rentYieldOfItem(item);
    case "precio":
      return item.priceUsd;
    case "m2":
      return item.usdPerM2;
    case "parecidos":
      return bandGap(item);
    case "cierra":
      return item.bestUse?.best?.stress.strict.maxPurchaseUsd ?? null;
    case "baja":
      return item.lastPriceCut === null
        ? null
        : Number(item.lastPriceCut.fraction);
    case "fecha":
      return item.lastPriceCut === null
        ? null
        : Date.parse(item.lastPriceCut.at);
    case "dias":
      return item.daysListed;
    case "ubicacion":
      return locationTierRank(item.locationTier);
    case "novedad":
      return latestRecent(item);
  }
}

/** Estable: a igual cifra queda el orden que traía. Lo que falta va último. */
export function sortOpportunities<R extends IndexedRanked>(
  items: readonly R[],
  { key, direction }: OpportunitySort,
): R[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    if (left === null || right === null)
      return left === right ? 0 : left === null ? 1 : -1;
    return (left - right) * sign;
  });
}
