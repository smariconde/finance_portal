import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
import { bestUseVerdict } from "@/modules/real-estate/domain/best-use-verdict";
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
import { barrioLabel } from "./_components/listing-format";
import { LocationRefresh } from "./_components/location-refresh";
import {
  FocusChips,
  OpportunityFilters,
  VerdictTiles,
} from "./_components/opportunity-controls";
import { OpportunityList, UnrankedTable } from "./_components/opportunity-list";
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

/** Tarjetas de un foco antes de «Ver todos». */
const FIRST_CARDS = 30;
/** Si nada pasa, las más cercanas. */
const NEAREST_CARDS = 6;

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * `/inmuebles` abre con las decisiones (`F13-11`, ADR 0089 Decisión 11): una
 * tarjeta de veredicto por casa (`F13-21`), por el margen de su mejor uso,
 * con lo nuevo desde la visita anterior (ADR 0079). Sólo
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
        nav={
          <div className="flex flex-wrap items-center gap-1">
            <RealEstateNav current="opportunities" />
            <InfoTip title="Cómo se lee" wide>
              <p>
                <strong>Pasa</strong>: cierra a lo que piden, con la obra 25 %
                más cara: 15 % anual en dólares si se vende, 8 % neto si se
                alquila. <strong>A negociar</strong>: cierra bajando hasta 15 %.
              </p>
              <p>
                La barra mide desde cero: el punto es lo que pide; la raya
                verde, hasta dónde cierra. El tramo fuerte es lo que sobra o lo
                que hay que bajar.
              </p>
              <p>
                Cada casa entra una vez, al precio más bajo que se pide por
                ella. «Nuevo» es un alta de los últimos{" "}
                {OPPORTUNITY_PARAMETERS.newWithinDays} días. Ordena; no
                recomienda.
              </p>
              <p className="text-xs">
                {OPPORTUNITY_RANKING_VERSION} · {BEST_USE_VERSION} ·{" "}
                {DEAL_STRESS_VERSION} · {AVM_COMPARABLE_VERSION}
              </p>
            </InfoTip>
          </div>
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
      names.set(location.barrio.barrioKey, barrioLabel(location.barrio.name));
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
  // Sin foco la vista abre con lo que decide: lo que pasa y lo que casi; si
  // nada llega, lo más cerca. «Ver todos» abre el resto.
  const potable = view.ranked.filter((item) => {
    const verdict = bestUseVerdict(item.bestUse);
    return verdict === "passes" || verdict === "almost";
  });
  const deciding = query.filter.focus === null && !query.showAll;
  const shown = query.showAll
    ? view.ranked
    : !deciding
      ? view.ranked.slice(0, FIRST_CARDS)
      : potable.length > 0
        ? potable
        : view.ranked.slice(0, NEAREST_CARDS);
  const { filter } = query;
  const filtered =
    filter.propertyType !== null ||
    filter.barrio !== null ||
    filter.minUsd !== null ||
    filter.maxUsd !== null;

  return (
    <div className="flex flex-col gap-5">
      <VisitRecorder readAt={readAt} />
      <VerdictTiles summary={view.summary} query={query} />
      <FocusChips
        summary={view.summary}
        reading={reading}
        query={query}
        hiddenFarBelow={view.hiddenFarBelow}
      />
      <Fold
        key={opportunityHref(query, {})}
        summary="Filtrar"
        divided={false}
        defaultOpen={filtered}
      >
        <OpportunityFilters
          query={query}
          barrios={barrioOptions}
          keep={query.review ? { revisar: "1" } : undefined}
        />
      </Fold>

      <section aria-labelledby="ranked-title" className="flex flex-col gap-3">
        <h2
          id="ranked-title"
          className={
            deciding && potable.length === 0 && shown.length > 0
              ? "text-base font-semibold"
              : "sr-only"
          }
        >
          {deciding && potable.length === 0
            ? "Nada pasa: lo más cerca"
            : "Avisos por veredicto"}
        </h2>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ningún aviso en esta vista.
          </p>
        ) : (
          <OpportunityList
            items={shown}
            addressOf={addressOf}
            barrioNameOf={barrioNameOf}
            proposalOf={(key) => unitProposalOf(market, key)}
          />
        )}
        {shown.length < view.ranked.length ? (
          <Link
            href={opportunityHref(query, { showAll: true }) as Route}
            scroll={false}
            className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
          >
            Ver los {view.ranked.length.toLocaleString("es-AR")}
          </Link>
        ) : null}
      </section>

      {view.unranked.length > 0 ? (
        <Fold
          summary={
            <>
              Sin valor de referencia
              <span className="numeric font-normal text-muted-foreground">
                {view.unranked.length}
              </span>
            </>
          }
        >
          <UnrankedTable
            items={view.unranked}
            addressOf={addressOf}
            barrioNameOf={barrioNameOf}
          />
        </Fold>
      ) : null}

      <Fold summary="Capturas recientes">
        <RecentListingsTable market={market} valuation={valuation} />
      </Fold>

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
    </div>
  );
}
