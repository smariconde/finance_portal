import type { AvmBand } from "./avm-comparable";
import type { ScopeBasis } from "./deal-cases";
import { REMODEL_SCOPES, type RemodelScope } from "./deal-parameters";
import {
  buyFactor,
  resaleValue,
  worksMultiplier,
  type DealParameters,
} from "./deal-settings";
import type { PropertyType } from "./listing-capture";
import type { ListingConfidence } from "./listing-confidence";
import { needsReview, type ListingQuality } from "./listing-quality";
import type { PortfolioStage } from "./listing-portfolio";
import type { UnitHistory } from "./listing-price-history";
import { OPPORTUNITY_PARAMETERS } from "./opportunity-ranking";
import type { DiscardMark } from "./thesis-today";

/**
 * La casa para vivir (`home-search-1.2.0`, `F13-12`). Una tesis del owner con
 * el caso «vivir» declara tipos y barrios, y acá salen **todas** las casas en
 * venta que entran, sean oportunidad o no: vivir no es un negocio que pasa o no
 * pasa. La casa la evalúa el owner; esto dice cuánto sale y qué cambió.
 *
 * - **Cuánto sale**: compra con sus gastos más la obra en los tres alcances de
 *   `remodel-scope-2.0.0`, con las mismas cuentas que `deal-livein-2.0.0`. No
 *   pide banda: sin ella sólo falta la referencia de comprarla terminada.
 * - **Orden**: por percentil en su banda, de menor a mayor; después los precios
 *   a revisar (menos de la mitad del p25) y al final lo que no tiene banda.
 * - **Oportunidad**: pide menos que el p25 de su banda y no es un precio a
 *   revisar. Es el mismo corte de `/inmuebles`; no recomienda.
 * - **Alertas**: entró o bajó en los últimos siete días. Es una ventana y no
 *   «desde tu visita», así abrir otra página de la sección no las consume.
 * - **Barrio**: el de la capa municipal por punto; sin él, el que declara el
 *   aviso, marcado.
 * - **Descartadas**: se cuentan y no se listan, salvo que hayan bajado.
 * - **Revisar** (`1.2.0`, `F15-01`): lo que tiene un motivo de
 *   `listing-quality-1.0.0` —no sólo un precio lejos de la banda— nunca es
 *   oportunidad y va con los precios a revisar.
 */
export const HOME_SEARCH_VERSION = "home-search-1.2.0";

/** Días que una casa nueva o una baja quedan marcadas. */
export const HOME_ALERT_DAYS = 7;

const DAY_MS = 86_400_000;

export type HomeCostGap = "no_price" | "no_covered_area" | "fx_unavailable";

export type HomeCost =
  | { readonly status: "unavailable"; readonly gaps: readonly HomeCostGap[] }
  | {
      readonly status: "computed";
      /** Precio más gastos y comisión del comprador. */
      readonly purchaseUsd: number;
      readonly scopes: readonly {
        readonly scope: RemodelScope;
        readonly remodelUsd: number;
        readonly totalUsd: number;
      }[];
      readonly suggested: RemodelScope;
      readonly scopeBasis: ScopeBasis;
      readonly conditionKnown: boolean;
      /** Comprar una así con la obra sugerida ya hecha (`resale-value-1.0.0`). */
      readonly finishedUsd: number | null;
    };

export function homeCost(input: {
  readonly priceUsd: number | null;
  readonly coveredAreaM2: number | null;
  readonly iccUsdPerM2: number | null;
  readonly suggested: RemodelScope;
  readonly scopeBasis: ScopeBasis;
  readonly conditionKnown: boolean;
  readonly band: AvmBand | null;
  readonly parameters: DealParameters;
}): HomeCost {
  const p = input.parameters;
  const { priceUsd, coveredAreaM2, iccUsdPerM2 } = input;
  const gaps: HomeCostGap[] = [];
  if (priceUsd === null) gaps.push("no_price");
  if (coveredAreaM2 === null || !(coveredAreaM2 > 0))
    gaps.push("no_covered_area");
  if (iccUsdPerM2 === null) gaps.push("fx_unavailable");
  if (gaps.length > 0) return { status: "unavailable", gaps };
  const purchase = priceUsd! * buyFactor(p);
  return {
    status: "computed",
    purchaseUsd: Math.round(purchase),
    scopes: REMODEL_SCOPES.map((scope) => {
      const remodel = coveredAreaM2! * iccUsdPerM2! * worksMultiplier(scope, p);
      return {
        scope,
        remodelUsd: Math.round(remodel),
        totalUsd: Math.round(purchase + remodel),
      };
    }),
    suggested: input.suggested,
    scopeBasis: input.scopeBasis,
    conditionKnown: input.conditionKnown,
    finishedUsd:
      input.band === null
        ? null
        : Math.round(
            resaleValue(input.band, "p50", input.suggested, p) *
              (1 - p.closingDiscount) *
              buyFactor(p),
          ),
  };
}

export type HomeCandidate = {
  /** `coveredAreaM2` se estimó por el lote (`lot-valuation-1.0.0`). */
  readonly areaEstimated?: true;
  /** El aviso que representa a la casa (`portal.id`). */
  readonly key: string;
  readonly unitKey: string;
  readonly propertyType: PropertyType;
  readonly barrio: string;
  readonly barrioBasis: "official" | "declared";
  readonly address: string | null;
  /** Dólares enteros, o `null` sin precio publicado o sin tipo de cambio. */
  readonly priceUsd: number | null;
  readonly coveredAreaM2: number | null;
  readonly bedrooms: number | null;
  readonly band: AvmBand | null;
  readonly percentile: number | null;
  readonly cost: HomeCost;
  readonly history: UnitHistory;
  readonly confidence: ListingConfidence;
  /** Con algún motivo, «Revisar» (`listing-quality-1.0.0`, `F15-01`). */
  readonly quality: ListingQuality;
  readonly stage: Exclude<PortfolioStage, "discarded"> | null;
  readonly discard: DiscardMark | null;
};

export type HomeRow = HomeCandidate & {
  readonly opportunity: boolean;
  /** Pide menos de la mitad del p25: el precio se revisa antes que nada. */
  readonly farBelowBand: boolean;
  /** En «Revisar»: nunca es oportunidad (`F15-01`). */
  readonly review: boolean;
  /** Cuándo entró, si fue en la ventana de alertas. */
  readonly enteredAt: string | null;
  /** Cuándo bajó, si fue en la ventana de alertas. */
  readonly droppedAt: string | null;
};

export type HomeSearch = {
  readonly version: typeof HOME_SEARCH_VERSION;
  readonly rows: readonly HomeRow[];
  readonly counts: {
    readonly opportunities: number;
    readonly entered: number;
    readonly dropped: number;
    /** Descartadas que no volvieron. */
    readonly discarded: number;
  };
  /** Claves sin ficha leída, en el orden de la vista: las pide el barrido. */
  readonly verify: readonly string[];
};

function recent(at: string | null, now: string): string | null {
  return at !== null &&
    Date.parse(now) - Date.parse(at) <= HOME_ALERT_DAYS * DAY_MS
    ? at
    : null;
}

export function homeSearch(input: {
  readonly homes: readonly HomeCandidate[];
  readonly now: string;
}): HomeSearch {
  const rows: HomeRow[] = [];
  let discarded = 0;
  for (const home of input.homes) {
    if (home.discard !== null && !home.discard.returned) {
      discarded += 1;
      continue;
    }
    const { band, priceUsd, history } = home;
    const farBelowBand =
      band !== null &&
      priceUsd !== null &&
      priceUsd < band.p25 * OPPORTUNITY_PARAMETERS.farBelowFraction;
    const review = farBelowBand || needsReview(home.quality);
    rows.push({
      ...home,
      farBelowBand,
      review,
      opportunity:
        band !== null && priceUsd !== null && priceUsd < band.p25 && !review,
      // Lo que ya estaba cuando el barrido empezó no entró: se lo encontró.
      enteredAt: history.seenSinceCoverageStart
        ? null
        : recent(history.firstSeenAt, input.now),
      droppedAt: recent(history.lastPriceCut?.at ?? null, input.now),
    });
  }
  const group = (row: HomeRow) =>
    row.percentile === null ? 2 : row.review ? 1 : 0;
  rows.sort(
    (a, b) =>
      group(a) - group(b) ||
      (a.percentile ?? 0) - (b.percentile ?? 0) ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  const count = (matches: (row: HomeRow) => boolean) =>
    rows.filter(matches).length;
  return {
    version: HOME_SEARCH_VERSION,
    rows,
    counts: {
      opportunities: count((row) => row.opportunity),
      entered: count((row) => row.enteredAt !== null),
      dropped: count((row) => row.droppedAt !== null),
      discarded,
    },
    verify: rows
      .filter((row) => row.confidence.missing.includes("detail_seen"))
      .map((row) => row.key),
  };
}
