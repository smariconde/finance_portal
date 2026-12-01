import type { Metadata } from "next";
import { Suspense } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import {
  LISTING_MAP_VERSION,
  readListingMap,
} from "@/modules/real-estate/application/listing-map";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import { CORDOBA_BASEMAP } from "@/modules/real-estate/domain/cordoba-basemap";
import type { LocationReading } from "@/modules/real-estate/domain/listing-location";
import {
  foldPortfolio,
  type PortfolioStage,
} from "@/modules/real-estate/domain/listing-portfolio";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import { LOCATION_PRECISION_VERSION } from "@/modules/real-estate/domain/location-precision";
import { PRECISION_LABELS } from "@/modules/real-estate/domain/location-view";
import { parseOpportunityQuery } from "@/modules/real-estate/domain/opportunity-query";
import { filterOpportunities } from "@/modules/real-estate/domain/opportunity-ranking";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import {
  ListingMapView,
  MapLegend,
  type MapViewPoint,
} from "../_components/listing-map-view";
import { ListingsUnavailable } from "../_components/listings-unavailable";
import { OpportunityFilters } from "../_components/opportunity-controls";
import { ZONE_LABELS } from "../_components/opportunity-list";
import { STAGE_LABELS } from "../_components/portfolio-labels";
import { RealEstateNav } from "../_components/real-estate-nav";

export const metadata: Metadata = {
  title: "Mapa de inmuebles | Portal Financiero",
  description:
    "Los avisos de venta sobre el mapa de Córdoba, por su lugar en la banda y con la precisión de su ubicación.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

type SearchParams = Record<string, string | string[] | undefined>;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * El mapa de los avisos (`F13-10`, ADR 0089): los mismos avisos y filtros
 * que la lista, sobre el extracto propio de Córdoba. Sólo lee lo guardado; la
 * ubicación se pone al día al abrir la lista o la ficha.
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
        nav={<RealEstateNav current="map" />}
        lead={
          <>
            Los avisos sobre el mapa
            <InfoTip title="Qué dibuja">
              <p>
                Cada casa es un punto, con la ubicación más precisa de sus
                avisos. Hueco es la cuadra o un pin que el portal repite: no
                ubica la casa. Lo que sólo tiene barrio no se dibuja.
              </p>
              <p>
                El tono es el lugar del precio en su banda; no es una
                recomendación.
              </p>
              <p className="numeric text-xs text-muted-foreground">
                {LISTING_MAP_VERSION} · {LOCATION_PRECISION_VERSION} ·{" "}
                {CORDOBA_BASEMAP.version}
              </p>
            </InfoTip>
          </>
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

function barrioNames(
  locations: ReadonlyMap<string, LocationReading>,
): Map<string, string> {
  const names = new Map<string, string>();
  for (const location of locations.values())
    if (location.barrio !== null)
      names.set(location.barrio.barrioKey, location.barrio.name);
  return names;
}

async function ListingMap({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const readAt = new Date().toISOString();
  let loaded;
  try {
    const [market, locations, rates, neighbors, landValues, portfolio] =
      await Promise.all([
        loadListingMarket(getListingStore(), readAt),
        getLocationStore().listListingLocations(),
        readUsdArsRates(readAt),
        loadBarrioNeighbors(getLocationStore()),
        loadLandValues(getLocationStore()),
        getPortfolioStore().listAll(),
      ]);
    const valuation = readListingValuation({
      market,
      locations,
      rates,
      neighbors,
      landValues,
    });
    loaded = {
      market,
      locations,
      portfolio,
      reading: readListingOpportunities({
        market,
        valuation,
        now: readAt,
        baseline: null,
        neighbors,
      }),
    };
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "listing map read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  const { market, locations, portfolio, reading } = loaded;

  const names = barrioNames(locations);
  const query = parseOpportunityQuery(
    await searchParams,
    new Set(names.keys()),
  );
  const view = filterOpportunities(reading, query.filter);
  const stages = new Map<string, PortfolioStage>();
  for (const [key, entries] of portfolio) {
    const stage = foldPortfolio(entries).stage;
    if (stage !== null) stages.set(key, stage);
  }
  const map = readListingMap({
    opportunities: [...view.ranked, ...view.unranked],
    market,
    locations,
    stages,
  });

  const points: MapViewPoint[] = map.points.map((point) => {
    const barrio =
      point.barrio === null ? null : (names.get(point.barrio) ?? null);
    return {
      key: point.key,
      href: `/inmuebles/${point.key}`,
      latitude: point.latitude,
      longitude: point.longitude,
      drawn: point.drawn,
      zone: point.zone,
      followed: point.stage !== null,
      title: point.address ?? PROPERTY_TYPE_LABELS[point.propertyType],
      lines: [
        [PROPERTY_TYPE_LABELS[point.propertyType], barrio]
          .filter((part) => part !== null)
          .join(" · "),
        point.priceUsd === null
          ? "Sin precio en dólares"
          : `US$ ${integer.format(point.priceUsd)}`,
        point.zone === null
          ? "Sin banda"
          : `${ZONE_LABELS[point.zone]} · percentil ${point.percentile}`,
        `Ubicación: ${PRECISION_LABELS[point.precision].toLowerCase()}`,
        ...(point.stage === null
          ? []
          : [`Cartera: ${STAGE_LABELS[point.stage].toLowerCase()}`]),
      ],
    };
  });
  const omitted =
    map.omitted.neighborhood_only +
    map.omitted.unlocated +
    map.omitted.not_read;
  const barrioOptions = [...names]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <div className="flex flex-col gap-4">
      <OpportunityFilters
        query={query}
        barrios={barrioOptions}
        path="/inmuebles/mapa"
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <p className="numeric text-sm">
          <span className="font-medium">{integer.format(points.length)}</span>{" "}
          <span className="text-muted-foreground">en el mapa</span>
          {omitted > 0 ? (
            <span className="text-muted-foreground">
              {" "}
              · {integer.format(omitted)} sin punto (
              {[
                map.omitted.neighborhood_only > 0
                  ? `${integer.format(map.omitted.neighborhood_only)} sólo barrio`
                  : null,
                map.omitted.unlocated > 0
                  ? `${integer.format(map.omitted.unlocated)} sin ubicación`
                  : null,
                map.omitted.not_read > 0
                  ? `${integer.format(map.omitted.not_read)} sin leer`
                  : null,
              ]
                .filter((part) => part !== null)
                .join(", ")}
              )
            </span>
          ) : null}
        </p>
        <MapLegend />
      </div>
      <ListingMapView points={points} bounds={map.bounds} />
      <p className="numeric text-xs text-muted-foreground">
        Avisos de Remax · leído{" "}
        <time dateTime={readAt}>{formatDateTime(readAt)}</time> · mapa base{" "}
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
