import { computeContentHash } from "@/modules/ingestion/domain/content-hash";

import type { BarrioPrices } from "../domain/barrio-prices";
import { indexBestUse, leanBestUse } from "../domain/best-use";
import { isCandidate, type ListingVerdict } from "../domain/best-use-verdict";
import type { Condition, RealEstatePortal } from "../domain/listing-capture";
import type { ExclusionProposal } from "../domain/listing-exclusion";
import type { SellerTag } from "../domain/listing-capture";
import type { LocationReading } from "../domain/listing-location";
import { portalOfKey, shownPortals } from "../domain/listing-portals";
import {
  opportunityVerdict,
  recentMarks,
  sinceVisitMarks,
  type IndexedRanked,
  type IndexedReading,
  type IndexedUnranked,
  type ListingTraits,
  type Opportunity,
  type OpportunityReading,
  type RankedOpportunity,
  type UnrankedOpportunity,
} from "../domain/opportunity-ranking";
import type { SweepDirectives } from "../domain/sweep-directives-contract";
import {
  unitPhotoOf,
  unitPortalsOf,
  unitProposalOf,
  unitSellerTagsOf,
  type ListingMarketReading,
} from "./listing-market";
import type { EvaluationToday } from "./evaluation-today";
import type { EvidenceRental, UnitEvidence } from "./unit-evidence";
import { mapPlacementOf, type MapPlacement } from "./listing-map";

/**
 * Una corrida de evaluación de inmuebles (`real-estate-evaluation-1.0.0`,
 * `F15-03`, enmienda del 2026-12-16 de la ADR 0089): el mercado leído **una
 * vez**, con las mismas funciones que el render, y publicado como una fila por
 * casa. La lista, el mapa, las directivas del barrido y el MCP leen la última
 * corrida en vez de releer el mercado entero en cada render. Desde `1.1.0`
 * (tramo 2) publica también lo que «Hoy» y la cartera muestran
 * (`EvaluationToday`), en su propia columna.
 *
 * Cada fila guarda la lectura de la casa tal como la arma el ranking, con el
 * mejor uso sin sus escenarios (sólo los muestra la ficha) y sin las marcas de
 * «desde tu visita», que dependen de quién mira y se calculan al leer. Al lado,
 * lo que la tarjeta y el mapa toman de los avisos: dirección, foto, propuesta
 * de exclusión, etiquetas del vendedor, hechos y dónde se dibuja.
 *
 * Desde `1.4.0` (`F15-02`) cada negocio del mejor uso lleva qué tiene que salir
 * bien (`deal-breakeven-1.0.0`): una corrida anterior no lo tiene y se rehace.
 *
 * Desde `1.5.0` (`F15-13`) los negocios que construyen pagan la obra en su
 * momento (`deal-stress-4.0.0`): una corrida anterior decidía con la obra el
 * primer día y se rehace.
 *
 * Desde `1.6.0` (`F15-14`) dice en qué portales sigue publicada cada casa.
 *
 * Desde `1.7.0` (`F15-15`) publica la evidencia de cada casa
 * (`unit-evidence-1.0.0`) en su propia columna, y con las filas del asistente
 * los alquileres de la muestra y a qué casa pertenece cada aviso repetido.
 *
 * Desde `1.8.0` (`F15-16`) la renta sale sin los alquileres amoblados,
 * temporarios ni imposibles (`listing-valuation-1.3.0`): una corrida anterior
 * los mezclaba y se rehace.
 *
 * Desde `1.9.0` (`F15-17`) cada casa lleva los pares de su zona
 * (`zone-pairs-1.0.0`) al lado del p50.
 *
 * Desde `1.10.0` (`F15-18`) cada negocio lleva su capital, plazo y ganancia
 * (`deal-figures.ts`): una corrida anterior no los tiene y se rehace.
 *
 * Desde `1.12.0` (`F15-21`) el índice lleva los rasgos por los que se filtra
 * (`ListingTraits`): sin ellos no había filtro por portal, dueño, dormitorios
 * ni superficie, ni forma de ver qué empezó a pasar.
 *
 * Desde `1.13.0` (`F15-22`) una casa sin superficie dice su precio, su barrio y
 * cuánto pide contra las parecidas, y el link para abrir su ficha.
 *
 * Desde `1.14.0` (`F15-23`) publica cuánto se pide por la misma propiedad en
 * cada barrio (`barrio-prices-1.0.0`), lo que colorea el mapa.
 *
 * Desde `1.15.0` (`F15-24`) valúa por su lote las casas de La Voz que no
 * publican metros cubiertos (`lot-valuation-1.0.0`).
 */
export const REAL_ESTATE_EVALUATION_VERSION = "real-estate-evaluation-1.15.0";

/** Lo que la tarjeta, el mapa y el MCP toman de los avisos de la casa. */
export type UnitDisplay = {
  /** Los avisos de la casa, el principal primero. */
  readonly members: readonly string[];
  readonly address: string | null;
  readonly barrioName: string | null;
  readonly photoUrl: string | null;
  /** Dónde está publicada, sólo si no es únicamente en el portal de su clave. */
  readonly portals?: readonly RealEstatePortal[];
  readonly proposal: ExclusionProposal | null;
  readonly sellerTags: readonly SellerTag[];
  readonly rooms: number | null;
  readonly bedrooms: number | null;
  readonly landAreaM2: string | null;
  readonly condition: Condition | null;
  readonly placement: MapPlacement;
  /** El aviso en su portal, sólo si le falta la ficha (`F15-22`). */
  readonly portalUrl?: string;
};

/** La lectura de una casa como la guarda la corrida: sin marcas de visita. */
export type StoredOpportunity =
  | Omit<RankedOpportunity, "sinceVisit">
  | Omit<UnrankedOpportunity, "sinceVisit">;

export type UnitEvaluation = {
  readonly unitKey: string;
  readonly opportunity: StoredOpportunity;
  readonly display: UnitDisplay;
  readonly verdict: ListingVerdict;
  /** Desde qué corrida pasa sin cortes, o `null` si hoy no pasa. */
  readonly passingSince: string | null;
};

export type EvaluationBarrio = {
  readonly barrioKey: string;
  readonly name: string;
};

/** Lo que la corrida publica sobre el mercado entero, aparte de las filas. */
export type EvaluationSummary = {
  readonly version: typeof REAL_ESTATE_EVALUATION_VERSION;
  readonly rankingVersion: OpportunityReading["version"];
  readonly staleGap: OpportunityReading["staleGap"];
  readonly coverageStart: string | null;
  /** Cuántos avisos son mercado: sin ninguno, la lista dice que no hay. */
  readonly listingCount: number;
  readonly barrios: readonly EvaluationBarrio[];
  /** Lo que el barrido visita además de sus búsquedas, por portal. */
  readonly directives: Readonly<
    Partial<Record<RealEstatePortal, SweepDirectives>>
  >;
};

/**
 * Las filas del dataset `properties` del asistente, ya armadas por quien
 * publica (`F15-03`, desde `1.3.0`): la corrida sólo las guarda, comprimidas,
 * con los nombres de sus campos para que una fila de otra forma no se lea.
 * Se derivan enteras de las unidades, así que no entran en el hash.
 */
export type AssistantRows = {
  readonly fields: readonly string[];
  readonly rows: readonly Readonly<
    Record<string, string | number | boolean | null>
  >[];
  /** Los alquileres de la muestra (`F15-15`): un comparable no es una venta. */
  readonly rentals?: readonly EvidenceRental[];
  /** Aviso que no es el principal → clave de su casa (`F15-15`). */
  readonly aliases?: Readonly<Record<string, string>>;
};

export type EvaluationPayload = {
  readonly summary: EvaluationSummary;
  readonly units: readonly UnitEvaluation[];
  readonly today: EvaluationToday;
  /** Lo que se pide por la misma propiedad en cada barrio (`F15-23`). */
  readonly barrioPrices?: BarrioPrices;
  readonly assistantRows?: AssistantRows;
  /**
   * La evidencia de cada casa por la clave de su aviso (`F15-15`). Se deriva de
   * lo que la corrida leyó y dice cuándo se vio cada aviso, así que no entra
   * en el hash.
   */
  readonly evidence?: ReadonlyMap<string, UnitEvidence>;
};

/** La lista de una corrida, sin lo de «Hoy», que se lee aparte. */
export type PublishedEvaluation = Omit<
  EvaluationPayload,
  "today" | "assistantRows" | "evidence" | "barrioPrices"
> & {
  readonly runId: string;
  /** El corte: el «ahora» con el que se leyó el mercado. */
  readonly evaluatedAt: string;
  readonly inputHash: string;
};

/** Lo de «Hoy» y la cartera de una corrida: unos KB. */
export type PublishedToday = {
  readonly runId: string;
  readonly evaluatedAt: string;
  readonly today: EvaluationToday;
};

function stored(item: Opportunity): StoredOpportunity {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sinceVisit: _sinceVisit, ...rest } = item;
  return {
    ...rest,
    bestUse: item.bestUse === null ? null : leanBestUse(item.bestUse),
  } as StoredOpportunity;
}

export function unitDisplayOf(
  key: string,
  market: ListingMarketReading,
  locations: ReadonlyMap<string, LocationReading>,
): UnitDisplay {
  const unitId = market.units.unitOf.get(key);
  const others =
    unitId === undefined
      ? []
      : (market.units.members.get(unitId) ?? []).filter(
          (member) => member !== key,
        );
  const facts = market.listings.get(key)?.revisions.at(-1)?.facts;
  const portals = unitPortalsOf(market, key);
  return {
    members: [key, ...others],
    address: facts?.addressDeclared ?? null,
    barrioName: locations.get(key)?.barrio?.name ?? null,
    photoUrl: unitPhotoOf(market, key),
    ...(portals === undefined ? {} : { portals }),
    proposal: unitProposalOf(market, key),
    sellerTags: unitSellerTagsOf(market, key),
    rooms: facts?.rooms ?? null,
    bedrooms: facts?.bedrooms ?? null,
    landAreaM2: facts?.landAreaM2 ?? null,
    condition: facts?.condition ?? null,
    placement: mapPlacementOf(key, market, locations),
  };
}

/**
 * Desde cuándo pasa: lo que traía la corrida anterior si ya pasaba, el corte de
 * esta si recién empieza, `null` si no pasa.
 */
export function passingSinceOf(
  previous:
    | { readonly verdict: ListingVerdict; readonly passingSince: string | null }
    | undefined,
  verdict: ListingVerdict,
  evaluatedAt: string,
): string | null {
  if (verdict !== "passes") return null;
  if (previous?.verdict === "passes" && previous.passingSince !== null)
    return previous.passingSince;
  return evaluatedAt;
}

export function evaluationPayloadOf(input: {
  readonly evaluatedAt: string;
  readonly market: ListingMarketReading;
  readonly locations: ReadonlyMap<string, LocationReading>;
  /** La lectura del ranking sin visita previa. */
  readonly opportunities: OpportunityReading;
  readonly barrioPrices?: BarrioPrices;
  readonly directives: EvaluationSummary["directives"];
  readonly today: EvaluationToday;
  /** Veredicto y `passingSince` de la corrida anterior, por casa. */
  readonly previous: ReadonlyMap<
    string,
    { readonly verdict: ListingVerdict; readonly passingSince: string | null }
  >;
}): EvaluationPayload {
  const { market, locations, opportunities } = input;
  const units = [...opportunities.ranked, ...opportunities.unranked].map(
    (item): UnitEvaluation => {
      const verdict = opportunityVerdict(item);
      return {
        unitKey: item.unitKey,
        opportunity: stored(item),
        display: {
          ...unitDisplayOf(item.key, market, locations),
          ...(item.status === "unranked" && item.pendingDetail !== undefined
            ? { portalUrl: market.listings.get(item.key)!.canonicalUrl }
            : {}),
        },
        verdict,
        passingSince: passingSinceOf(
          input.previous.get(item.unitKey),
          verdict,
          input.evaluatedAt,
        ),
      };
    },
  );
  const barrios = new Map<string, string>();
  for (const { barrio } of locations.values())
    if (barrio !== null) barrios.set(barrio.barrioKey, barrio.name);
  return {
    summary: {
      version: REAL_ESTATE_EVALUATION_VERSION,
      rankingVersion: opportunities.version,
      staleGap: opportunities.staleGap,
      coverageStart: market.coverageStart,
      listingCount: market.listings.size,
      barrios: [...barrios]
        .map(([barrioKey, name]) => ({ barrioKey, name }))
        .sort((a, b) => a.barrioKey.localeCompare(b.barrioKey)),
      directives: input.directives,
    },
    units,
    today: input.today,
    ...(input.barrioPrices === undefined
      ? {}
      : { barrioPrices: input.barrioPrices }),
  };
}

/**
 * La lista como la leería el ranking con esa visita previa: las filas en el
 * orden guardado, con «desde tu visita» calculado ahora.
 */
export function opportunityReadingOf(
  evaluation: {
    readonly summary: Pick<EvaluationSummary, "rankingVersion" | "staleGap">;
    readonly units: EvaluationPayload["units"];
  },
  baseline: string | null,
): OpportunityReading {
  const ranked: RankedOpportunity[] = [];
  const unranked: UnrankedOpportunity[] = [];
  for (const { opportunity, passingSince } of evaluation.units) {
    const sinceVisit = sinceVisitMarks(opportunity, baseline, passingSince);
    if (opportunity.status === "ranked")
      ranked.push({ ...opportunity, sinceVisit });
    else unranked.push({ ...opportunity, sinceVisit });
  }
  return {
    version: evaluation.summary.rankingVersion,
    baseline,
    ranked,
    unranked,
    staleGap: evaluation.summary.staleGap,
  };
}

/** Lo que la tarjeta y el mapa buscan por la clave del aviso principal. */
export function displaysByKey(
  evaluation: Pick<EvaluationPayload, "units">,
): ReadonlyMap<string, UnitDisplay> {
  return new Map(
    evaluation.units.map((unit) => [unit.opportunity.key, unit.display]),
  );
}

/** Cuántas casas pasan o casi: lo que la página cuenta arriba. */
export function candidateCount(evaluation: EvaluationPayload): number {
  return evaluation.units.filter((unit) => isCandidate(unit.verdict)).length;
}

/**
 * El hash de lo que la corrida publica, sin el corte ni `passingSince`, que
 * cambian con el tiempo: es la procedencia de la corrida, y dos corridas con el
 * mismo hash dicen lo mismo de cada casa.
 */
export function evaluationContentHash(payload: EvaluationPayload): string {
  return computeContentHash({
    summary: payload.summary,
    units: payload.units.map((unit) => ({
      unitKey: unit.unitKey,
      opportunity: unit.opportunity,
      display: unit.display,
      verdict: unit.verdict,
    })),
    today: payload.today,
    ...(payload.barrioPrices === undefined
      ? {}
      : { barrioPrices: payload.barrioPrices }),
  });
}

// ── Índice (`real-estate-evaluation-1.2.0`) ─────────────────────────────────

/** Una casa del índice como la guarda la corrida: sin marcas de visita. */
export type StoredIndexed =
  Omit<IndexedRanked, "sinceVisit"> | Omit<IndexedUnranked, "sinceVisit">;

/**
 * Lo que la lista y el mapa leen de **todas** las casas: lo que filtra,
 * ordena y cuenta, y dónde se dibuja. Las tarjetas que se muestran traen su
 * fila completa aparte.
 */
export type IndexEntry = {
  readonly opportunity: StoredIndexed;
  readonly placement: MapPlacement;
  readonly address: string | null;
  /** Los avisos de la casa, sólo si son más de uno. */
  readonly members?: readonly string[];
  /** Dónde está publicada, como en `UnitDisplay`. */
  readonly portals?: readonly RealEstatePortal[];
  /** Los rasgos sin los portales; ausente antes de `1.12.0`. */
  readonly traits?: Omit<ListingTraits, "portals">;
};

export type EvaluationIndex = {
  readonly entries: readonly IndexEntry[];
  /** Ausente en una corrida anterior a `1.14.0`. */
  readonly barrioPrices?: BarrioPrices;
};

/** Las filas del asistente de una corrida, con lo que arma la lectura de una casa. */
export type PublishedAssistantRows = {
  readonly runId: string;
  readonly evaluatedAt: string;
  readonly summary: Pick<EvaluationSummary, "rankingVersion" | "staleGap">;
  readonly assistantRows: AssistantRows;
};

/** Lo que la lista y el mapa leen de una corrida: decenas de KB. */
export type PublishedIndex = {
  readonly runId: string;
  readonly evaluatedAt: string;
  readonly summary: EvaluationSummary;
  readonly index: EvaluationIndex;
};

function indexedOf(item: StoredOpportunity): StoredIndexed {
  const base = {
    key: item.key,
    unitKey: item.unitKey,
    propertyType: item.propertyType,
    firstSeenAt: item.firstSeenAt,
    daysListed: item.daysListed,
    daysListedAtMost: item.daysListedAtMost,
    lastPriceCut: item.lastPriceCut,
    locationTier: item.locationTier,
    alerts: item.alerts.map((alert) => ({ kind: alert.kind })),
    bestUse: item.bestUse === null ? null : indexBestUse(item.bestUse),
    quality: { reasons: item.quality.reasons },
    barrio: item.barrio,
  };
  return item.status === "ranked"
    ? {
        ...base,
        status: "ranked",
        priceUsd: item.priceUsd,
        usdPerM2: item.usdPerM2,
        band: { p50: item.band.p50 },
      }
    : {
        ...base,
        status: "unranked",
        priceUsd: item.priceUsd,
        ...(item.pendingDetail === undefined
          ? {}
          : { pendingDetail: item.pendingDetail }),
      };
}

export function evaluationIndexOf(
  units: readonly Pick<
    UnitEvaluation,
    "opportunity" | "display" | "passingSince"
  >[],
  barrioPrices?: BarrioPrices,
): EvaluationIndex {
  return {
    ...(barrioPrices === undefined ? {} : { barrioPrices }),
    entries: units.map(({ opportunity, display, passingSince }) => ({
      opportunity: indexedOf(opportunity),
      placement: display.placement,
      address: display.address,
      ...(display.members.length > 1 ? { members: display.members } : {}),
      ...(display.portals === undefined ? {} : { portals: display.portals }),
      traits: {
        ownerDirect: display.sellerTags.includes("owner_direct"),
        bedrooms: display.bedrooms,
        areaM2: opportunity.status === "ranked" ? opportunity.areaM2 : null,
        passingSince,
      },
    })),
  };
}

/** Cuándo se vio el primer aviso de cada portal: el arranque de su barrido. */
function sweepStarts(
  index: EvaluationIndex,
): ReadonlyMap<RealEstatePortal | null, string> {
  const starts = new Map<RealEstatePortal | null, string>();
  for (const { opportunity } of index.entries) {
    const portal = portalOfKey(opportunity.key);
    const start = starts.get(portal);
    if (
      start === undefined ||
      Date.parse(opportunity.firstSeenAt) < Date.parse(start)
    )
      starts.set(portal, opportunity.firstSeenAt);
  }
  return starts;
}

/** Lo que depende de quién mira y cuándo: visita, novedades y rasgos. */
function entryMarks(
  index: EvaluationIndex,
  baseline: string | null,
  now: string,
): (
  entry: IndexEntry,
) => Pick<IndexedRanked, "sinceVisit" | "recent" | "traits"> {
  const starts = sweepStarts(index);
  return ({ opportunity, portals, traits }) => {
    const passingSince = traits?.passingSince ?? null;
    return {
      sinceVisit: sinceVisitMarks(opportunity, baseline, passingSince),
      recent: recentMarks(
        { ...opportunity, passingSince },
        now,
        starts.get(portalOfKey(opportunity.key)) ?? null,
      ),
      ...(traits === undefined
        ? {}
        : {
            traits: {
              ...traits,
              portals: shownPortals(opportunity.key, portals),
            },
          }),
    };
  };
}

/** El índice con «desde tu visita» y las novedades calculadas para quien mira. */
export function indexReadingOf(
  index: EvaluationIndex,
  baseline: string | null,
  now: string,
): IndexedReading {
  const ranked: IndexedRanked[] = [];
  const unranked: IndexedUnranked[] = [];
  const marksOf = entryMarks(index, baseline, now);
  for (const entry of index.entries) {
    const { opportunity } = entry;
    if (opportunity.status === "ranked")
      ranked.push({ ...opportunity, ...marksOf(entry) });
    else unranked.push({ ...opportunity, ...marksOf(entry) });
  }
  return { ranked, unranked };
}
