import type { Metadata } from "next";
import { Suspense } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  LISTING_MAP_VERSION,
  listingMapOf,
} from "@/modules/real-estate/application/listing-map";
import {
  loadBarrioShapes,
  type BarrioShape,
} from "@/modules/real-estate/application/barrio-map";
import { CORDOBA_BASEMAP } from "@/modules/real-estate/domain/cordoba-basemap";
import {
  foldPortfolio,
  type PortfolioStage,
} from "@/modules/real-estate/domain/listing-portfolio";
import { shownPortals } from "@/modules/real-estate/domain/listing-portals";
import {
  PORTAL_LABELS,
  PROPERTY_TYPE_LABELS,
} from "@/modules/real-estate/domain/listing-view";
import { LOCATION_PRECISION_VERSION } from "@/modules/real-estate/domain/location-precision";
import {
  BARRIO_PRICE_TYPES,
  BARRIO_PRICES_VERSION,
  isBorrowed,
  rankBarrioPrices,
  type BarrioPrices,
} from "@/modules/real-estate/domain/barrio-prices";
import { PRECISION_LABELS } from "@/modules/real-estate/domain/location-view";
import {
  opportunityHref,
  parseOpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import { filterOpportunities } from "@/modules/real-estate/domain/opportunity-ranking";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import {
  publishedPortals,
  readEvaluatedMarket,
} from "@/server/real-estate/read-evaluated-market";

import type { MapBarrio, MapBarrioValue } from "../_components/barrio-layer";
import { EvaluationRefresh } from "../_components/evaluation-refresh";
import { barrioOptions, labelledBarrios } from "../_components/listing-format";
import {
  ListingMapView,
  type MapViewPoint,
} from "../_components/listing-map-view";
import { ListingsUnavailable } from "../_components/listings-unavailable";
import { OpportunityToolbar } from "../_components/opportunity-toolbar";
import {
  DEAL_KIND_LABELS,
  STAGE_LABELS,
} from "../_components/portfolio-labels";
import { RealEstateNav } from "../_components/real-estate-nav";
import { VERDICT_STYLE } from "../_components/verdict-card";
import { bestUseLine } from "../_components/verdict-labels";

export const metadata: Metadata = {
  title: "Mapa de inmuebles | Torii Financiero",
  description:
    "Los avisos de venta sobre el mapa de Córdoba, por su veredicto y con la precisión de su ubicación.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

type SearchParams = Record<string, string | string[] | undefined>;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * El mapa de los avisos (`F13-10`, ADR 0089): la tercera vista de la lista, con
 * sus mismos avisos, veredictos y filtros, sobre el extracto propio de Córdoba.
 * Lee la última corrida de evaluación (`F15-03`); la ubicación se pone al día
 * al abrir la lista o la ficha.
 */
export default async function RealEstateMapPage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="El mapa de avisos" />;
  }
  return (
    <PageContainer>
      <PageHeader
        id="mapa-title"
        title="Inmuebles"
        nav={
          <div className="flex flex-wrap items-center gap-1">
            <RealEstateNav current="opportunities" />
            <InfoTip title="Qué dibuja">
              <p>
                Cada casa es un punto, con la ubicación más precisa de sus
                avisos. Hueco es la cuadra o un pin que el portal repite: no
                ubica la casa. Lo que sólo tiene barrio no se dibuja.
              </p>
              <p>
                El color es el veredicto de su mejor negocio o, en Renta, de
                alquilarla; no recomienda.
              </p>
              <p>
                El fondo compara barrios: cuánto se pide en cada uno por la{" "}
                <strong>misma</strong> propiedad, así no pesa que en uno haya
                casas más grandes. Más intenso es más caro. No mide seguridad ni
                servicios. Con el nombre en cursiva, el valor sale de los
                barrios de al lado; sin color, faltan avisos.
              </p>
              <p className="numeric text-xs text-muted-foreground">
                {LISTING_MAP_VERSION} · {BARRIO_PRICES_VERSION} ·{" "}
                {LOCATION_PRECISION_VERSION} · {CORDOBA_BASEMAP.version}
              </p>
            </InfoTip>
          </div>
        }
      />
      <Suspense
        fallback={<RouteLoading label="Cargando el mapa" shape="list" />}
      >
        <ListingMap searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}

/** Sin la capa el mapa se dibuja igual, sin color de fondo. */
async function readShapes(): Promise<readonly BarrioShape[]> {
  try {
    return await loadBarrioShapes(getLocationStore());
  } catch (error) {
    console.error(
      "barrio shapes read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return [];
  }
}

/** Cada polígono con el lugar de su barrio en cada capa. */
function mapBarriosOf(
  shapes: readonly BarrioShape[],
  prices: BarrioPrices | undefined,
  nameOf: (key: string) => string | null,
  hrefOf: (key: string) => string,
): readonly MapBarrio[] {
  if (prices === undefined) return [];
  const values = new Map<string, MapBarrio["values"]>();
  for (const type of BARRIO_PRICE_TYPES)
    for (const ranked of rankBarrioPrices(prices.byType[type] ?? {})) {
      const value: MapBarrioValue = {
        value: ranked.value,
        rank: ranked.rank,
        step: ranked.step,
        own: ranked.own,
        borrowed: isBorrowed(ranked),
      };
      values.set(ranked.barrio, {
        ...values.get(ranked.barrio),
        [type]: value,
      });
    }
  return shapes.map(({ barrioKey, name, geometry }) => ({
    key: barrioKey,
    name: nameOf(barrioKey) ?? name,
    href: nameOf(barrioKey) === null ? null : hrefOf(barrioKey),
    geometry,
    values: values.get(barrioKey) ?? {},
  }));
}

async function ListingMap({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const readAt = new Date().toISOString();
  let loaded;
  try {
    const [evaluated, portfolio, shapes] = await Promise.all([
      readEvaluatedMarket(readAt),
      getPortfolioStore().listAll(),
      readShapes(),
    ]);
    loaded = { evaluated, portfolio, shapes };
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "listing map read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  const { evaluated, portfolio, shapes } = loaded;
  if (evaluated === null)
    return <EvaluationRefresh evaluatedAt={null} renderedAt={readAt} />;
  const { evaluation, reading, entryOf } = evaluated;

  const names = labelledBarrios(evaluated.barrios);
  const query = parseOpportunityQuery(
    await searchParams,
    new Set(names.keys()),
    "map",
  );
  const view = filterOpportunities(reading, query.filter, {
    includeReview: query.review,
  });
  const stages = new Map<string, PortfolioStage>();
  for (const [key, entries] of portfolio) {
    const stage = foldPortfolio(entries).stage;
    if (stage !== null) stages.set(key, stage);
  }
  const map = listingMapOf({
    opportunities: [...view.ranked, ...view.unranked],
    placementOf: (key) =>
      entryOf(key)?.placement ?? { kind: "omitted", reason: "not_read" },
    addressOf: (key) => entryOf(key)?.address ?? null,
    membersOf: (key) => entryOf(key)?.members ?? [key],
    stages,
  });

  const points: MapViewPoint[] = map.points.map((point) => {
    const barrio =
      point.barrio === null ? null : (names.get(point.barrio) ?? null);
    const reading = bestUseLine(point.bestUse);
    return {
      key: point.key,
      href: `/inmuebles/${point.key}`,
      latitude: point.latitude,
      longitude: point.longitude,
      drawn: point.drawn,
      verdict: point.verdict,
      followed: point.stage !== null,
      barrio: point.barrio,
      portals: shownPortals(point.key, entryOf(point.key)?.portals),
      title: point.address ?? PROPERTY_TYPE_LABELS[point.propertyType],
      lines: [
        [PROPERTY_TYPE_LABELS[point.propertyType], barrio]
          .filter((part) => part !== null)
          .join(" · "),
        point.priceUsd === null
          ? "Sin precio en dólares"
          : `USD ${integer.format(point.priceUsd)}`,
        [
          VERDICT_STYLE[point.verdict].label,
          reading.kind === null ? null : DEAL_KIND_LABELS[reading.kind],
          reading.headline,
        ]
          .filter((part) => part !== null)
          .join(" · "),
        `Ubicación: ${PRECISION_LABELS[point.precision].toLowerCase()}`,
        ...(point.stage === null
          ? []
          : [`Cartera: ${STAGE_LABELS[point.stage].toLowerCase()}`]),
      ],
    };
  });
  const barrios = mapBarriosOf(
    shapes,
    evaluation.index.barrioPrices,
    (key) => names.get(key) ?? null,
    (key) => opportunityHref(query, { filter: { barrios: [key] } }),
  );
  const { propertyType } = query.filter;
  const sources = [...new Set(points.flatMap((point) => point.portals))]
    .map((portal) => PORTAL_LABELS[portal])
    .sort();
  const omitted =
    map.omitted.neighborhood_only +
    map.omitted.unlocated +
    map.omitted.not_read;

  return (
    <div className="flex flex-col gap-4">
      <EvaluationRefresh
        evaluatedAt={evaluation.evaluatedAt}
        renderedAt={readAt}
      />
      <OpportunityToolbar
        query={query}
        summary={view.summary}
        reading={reading}
        hiddenReview={view.hiddenReview}
        barrios={barrioOptions(names)}
        portals={publishedPortals(evaluated.reading)}
      />
      <ListingMapView
        points={points}
        barrios={barrios}
        initialLayer={
          propertyType === "apartment" || propertyType === "land"
            ? propertyType
            : "house"
        }
        bounds={map.bounds}
      />
      <p className="numeric text-xs text-muted-foreground">
        {integer.format(points.length)} en el mapa
        {omitted === 0
          ? null
          : ` · ${integer.format(omitted)} sin punto que los ubique`}{" "}
        {sources.length === 0 ? null : `· ${sources.join(", ")} `}· evaluado{" "}
        <time dateTime={evaluation.evaluatedAt}>
          {formatDateTime(evaluation.evaluatedAt)}
        </time>{" "}
        · mapa base{" "}
        <a
          href={CORDOBA_BASEMAP.attribution.href}
          className="underline-offset-4 hover:underline"
        >
          © OpenStreetMap
        </a>{" "}
        (ODbL) vía Protomaps, build{" "}
        {`${CORDOBA_BASEMAP.build.slice(0, 4)}-${CORDOBA_BASEMAP.build.slice(4, 6)}-${CORDOBA_BASEMAP.build.slice(6)}`}
        , servido desde el portal
      </p>
    </div>
  );
}
