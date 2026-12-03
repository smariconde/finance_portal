import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  loadListingMarket,
  unitProposalOf,
} from "@/modules/real-estate/application/listing-market";
import { readBestUses } from "@/modules/real-estate/application/listing-deals";
import { readListingOpportunities } from "@/modules/real-estate/application/listing-opportunities";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import { AVM_COMPARABLE_VERSION } from "@/modules/real-estate/domain/avm-comparable";
import { BEST_USE_VERSION } from "@/modules/real-estate/domain/best-use";
import { DEAL_STRESS_VERSION } from "@/modules/real-estate/domain/deal-stress";
import type { LocationReading } from "@/modules/real-estate/domain/listing-location";
import {
  opportunityHref,
  parseOpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  OPPORTUNITY_PARAMETERS,
  OPPORTUNITY_RANKING_VERSION,
  filterOpportunities,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { visitBaseline } from "@/modules/surface-visits/domain/surface-visit";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getSurfaceVisitRepository } from "@/server/persistence/get-surface-visit-repository";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { ListingsUnavailable } from "./_components/listings-unavailable";
import { LocationRefresh } from "./_components/location-refresh";
import {
  OpportunityFilters,
  OpportunitySummaryTiles,
} from "./_components/opportunity-controls";
import {
  BandLegend,
  OpportunityList,
  UnrankedTable,
} from "./_components/opportunity-list";
import { RealEstateNav } from "./_components/real-estate-nav";
import { RecentListingsTable } from "./_components/recent-listings-table";
import { VisitRecorder } from "./_components/visit-recorder";

export const metadata: Metadata = {
  title: "Inmuebles | Portal Financiero",
  description:
    "Avisos de venta ordenados por el margen de su mejor uso, con su lugar en la banda y sus alertas.",
};

/** Ver [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

/** Filas antes de «Ver todos». */
const FIRST_ROWS = 40;

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * `/inmuebles` abre con las decisiones (`F13-11`, ADR 0089 Decisión 11): los
 * avisos de venta ordenados por su percentil en la banda de `F13-07`, las
 * alertas de `F13-05` y lo nuevo desde la visita anterior (ADR 0079). Sólo
 * lee lo guardado; la ubicación se pone al día al abrir (`F13-06`).
 */
export default async function RealEstatePage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return (
      <RuntimeLockedNotice health={health} surface="Los avisos inmobiliarios" />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        id="inmuebles-title"
        title="Inmuebles"
        nav={<RealEstateNav current="opportunities" />}
        lead={
          <>
            Avisos de venta por el margen de su mejor uso
            <InfoTip title="De dónde salen">
              <p>
                La extensión del perfil Inmuebles de Brave lee cada ficha y
                listado que se abre y los envía acá. Una revisión nueva sólo
                aparece cuando algo del aviso cambió.
              </p>
              <p>
                El orden describe precios pedidos frente a avisos parecidos; no
                es una recomendación.
              </p>
            </InfoTip>
          </>
        }
      />
      <LocationRefresh />
      <Suspense
        fallback={<RouteLoading label="Cargando los avisos" shape="list" />}
      >
        <Opportunities searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}

async function readBaseline(readAt: string): Promise<string | null> {
  try {
    return visitBaseline(
      await getSurfaceVisitRepository().read("inmuebles"),
      readAt,
    );
  } catch (error) {
    // Sin visita no se marca nada; la página sigue.
    console.error(
      "real estate visit read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return null;
  }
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

async function Opportunities({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const readAt = new Date().toISOString();
  let loaded;
  try {
    const [
      market,
      locations,
      rates,
      neighbors,
      landValues,
      baseline,
      portfolio,
    ] = await Promise.all([
      loadListingMarket(getListingStore(), readAt),
      getLocationStore().listListingLocations(),
      readUsdArsRates(readAt),
      loadBarrioNeighbors(getLocationStore()),
      loadLandValues(getLocationStore()),
      readBaseline(readAt),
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
      valuation,
      reading: readListingOpportunities({
        market,
        valuation,
        now: readAt,
        baseline,
        neighbors,
        bestUses: readBestUses({
          market,
          valuation,
          locations,
          rates,
          now: readAt,
          neighbors,
          landValues,
          portfolio,
        }),
      }),
    };
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "listings read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  const { market, locations, valuation, reading } = loaded;

  if (market.listings.size === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Todavía no hay avisos: se capturan al abrir una ficha o un listado en el
        perfil Inmuebles.
      </p>
    );
  }

  const names = barrioNames(locations);
  const query = parseOpportunityQuery(
    await searchParams,
    new Set(names.keys()),
  );
  const view = filterOpportunities(reading, query.filter, {
    includeFarBelow: query.review,
  });
  const barrioOptions = [...names]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const addressOf = (key: string) =>
    market.listings.get(key)?.revisions.at(-1)?.facts.addressDeclared ?? null;
  const barrioNameOf = (key: string | null) =>
    key === null ? null : (names.get(key) ?? null);
  const shown = query.showAll ? view.ranked : view.ranked.slice(0, FIRST_ROWS);

  return (
    <div className="flex flex-col gap-6">
      <VisitRecorder readAt={readAt} />
      <OpportunitySummaryTiles
        summary={view.summary}
        reading={reading}
        query={query}
      />
      <OpportunityFilters
        query={query}
        barrios={barrioOptions}
        keep={query.review ? { revisar: "1" } : undefined}
      />

      <section aria-labelledby="ranked-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2
            id="ranked-title"
            className="flex items-center gap-1 text-lg font-semibold"
          >
            Por su mejor uso
            <span className="numeric text-sm font-normal text-muted-foreground">
              {view.ranked.length}
            </span>
            <InfoTip title="Cómo se ordena">
              <p>
                Primero lo que más deja su mejor negocio —flip o desarrollo—
                sobre el precio, con la terminada al p50 y la obra 25 % más
                cara. Pasa si deja algo; casi, si pide hasta un 15 % de baja. Lo
                que no tiene negocio va al final, por percentil.
              </p>
              <p>
                Cada casa entra una vez, con el precio más bajo que se pide por
                ella. El percentil dice dónde cae ese precio entre avisos
                parecidos: 10 es que el 90 % pide más de lo esperado.
              </p>
              <p>
                La mediana del barrio es de los otros avisos del mismo tipo y
                barrio, con al menos {OPPORTUNITY_PARAMETERS.barrioMinUnits}.
                «Nuevo» es visto en los últimos{" "}
                {OPPORTUNITY_PARAMETERS.newWithinDays} días y no en el primer
                barrido.
              </p>
              <p>
                Reglas{" "}
                <code className="font-mono">{OPPORTUNITY_RANKING_VERSION}</code>
                , <code className="font-mono">{BEST_USE_VERSION}</code>,{" "}
                <code className="font-mono">{DEAL_STRESS_VERSION}</code> y{" "}
                <code className="font-mono">{AVM_COMPARABLE_VERSION}</code>.
              </p>
            </InfoTip>
          </h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <BandLegend />
            {query.review || view.hiddenFarBelow > 0 ? (
              <Link
                href={
                  opportunityHref(query, { review: !query.review }) as Route
                }
                scroll={false}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {query.review
                  ? "Ocultar precios a revisar"
                  : `Mostrar precios a revisar (${view.hiddenFarBelow})`}
              </Link>
            ) : null}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ningún aviso con banda en esta vista.
          </p>
        ) : (
          <OpportunityList
            items={shown}
            addressOf={addressOf}
            barrioNameOf={barrioNameOf}
            proposalOf={(key) => unitProposalOf(market, key)}
          />
        )}
        {!query.showAll && view.ranked.length > FIRST_ROWS ? (
          <Link
            href={opportunityHref(query, { showAll: true }) as Route}
            scroll={false}
            className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Ver los {view.ranked.length}
          </Link>
        ) : null}
      </section>

      {view.unranked.length > 0 ? (
        <section
          aria-labelledby="unranked-title"
          className="flex flex-col gap-3"
        >
          <h2
            id="unranked-title"
            className="flex items-baseline gap-1.5 text-lg font-semibold"
          >
            Sin orden
            <span className="numeric text-sm font-normal text-muted-foreground">
              {view.unranked.length}
            </span>
          </h2>
          <UnrankedTable
            items={view.unranked}
            addressOf={addressOf}
            barrioNameOf={barrioNameOf}
          />
        </section>
      ) : null}

      <p className="numeric text-xs text-muted-foreground">
        Remax · barrido desde{" "}
        {market.coverageStart === null ? (
          "—"
        ) : (
          <time dateTime={market.coverageStart}>
            {formatDateTime(market.coverageStart)}
          </time>
        )}{" "}
        · leído <time dateTime={readAt}>{formatDateTime(readAt)}</time>
        {reading.baseline === null ? null : (
          <>
            {" "}
            · tu visita anterior{" "}
            <time dateTime={reading.baseline}>
              {formatDateTime(reading.baseline)}
            </time>
          </>
        )}
      </p>

      <Fold summary="Capturas recientes">
        <RecentListingsTable market={market} valuation={valuation} />
      </Fold>
    </div>
  );
}
