import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import { shownPortals } from "@/modules/real-estate/domain/listing-portals";
import { AVM_COMPARABLE_VERSION } from "@/modules/real-estate/domain/avm-comparable";
import { BEST_USE_VERSION } from "@/modules/real-estate/domain/best-use";
import { isCandidate } from "@/modules/real-estate/domain/best-use-verdict";
import { DEAL_STRESS_VERSION } from "@/modules/real-estate/domain/deal-stress";
import {
  effectiveSort,
  leadingSort,
  opportunityHref,
  parseOpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  OPPORTUNITY_PARAMETERS,
  OPPORTUNITY_RANKING_VERSION,
  filterOpportunities,
  opportunityVerdict,
  sortOpportunities,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import {
  readEvaluatedMarket,
  readShownOpportunities,
} from "@/server/real-estate/read-evaluated-market";

import { ListingsUnavailable } from "./_components/listings-unavailable";
import { EvaluationRefresh } from "./_components/evaluation-refresh";
import { barrioOptions, labelledBarrios } from "./_components/listing-format";
import { LocationRefresh } from "./_components/location-refresh";
import {
  OpportunityCards,
  OpportunityTable,
  type ListingLookup,
} from "./_components/opportunity-list";
import { OpportunityToolbar } from "./_components/opportunity-toolbar";
import { RealEstateNav } from "./_components/real-estate-nav";
import { VisitRecorder } from "./_components/visit-recorder";

export const metadata: Metadata = {
  title: "Inmuebles | Torii Financiero",
  description:
    "Avisos de venta ordenados por lo que dejan como negocio o alquilados, con su lugar en la banda y sus alertas.",
};

/** Ver [ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

/** Casas antes de «Ver las…». */
const FIRST_ITEMS = 30;
/** Si nada pasa, las más cercanas. */
const NEAREST_ITEMS = 6;

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * `/inmuebles` es el mercado en una lista (`F13-31`): abre con lo que decide
 * —las casas que pasan o se negocian, como negocio o alquiladas— y se mira
 * en tarjetas, en una tabla que se ordena por cualquier cifra o en el mapa.
 * Lee la última corrida de evaluación (`F15-03`), no el mercado entero; al
 * abrir se ponen al día la ubicación (`F13-06`) y, si algo cambió, la corrida.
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
                <strong>Negocios</strong>: comprar, hacer algo y vender.{" "}
                <strong>Renta</strong>: comprar para alquilar. A cada uno se le
                pide lo suyo.
              </p>
              <p>
                <strong>Pasa</strong>: deja lo que le pedís a lo que piden, aun
                con la obra más cara. <strong>A negociar</strong>: lo deja si
                baja.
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

async function Opportunities({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const readAt = new Date().toISOString();
  let evaluated;
  try {
    evaluated = await readEvaluatedMarket(readAt);
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "listings read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }

  if (evaluated === null)
    return <EvaluationRefresh evaluatedAt={null} renderedAt={readAt} />;
  const { evaluation, reading } = evaluated;
  const { summary } = evaluation;

  if (summary.listingCount === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Todavía no hay avisos: se capturan al abrir una ficha o un listado en el
        perfil Inmuebles.
      </p>
    );
  }

  const names = labelledBarrios(evaluated.barrios);
  const query = parseOpportunityQuery(
    await searchParams,
    new Set(names.keys()),
  );
  const view = filterOpportunities(reading, query.filter, {
    includeReview: query.review,
  });
  // Sin foco la vista abre con lo que decide: lo que pasa y lo que se negocia;
  // si nada llega, lo más cerca. «Todos» abre el resto.
  const deciding = query.filter.focus === null;
  const decided = deciding
    ? view.ranked.filter((item) => {
        const verdict = opportunityVerdict(item);
        // Con «Revisar» pedido, lo que está en revisión también abre.
        return isCandidate(verdict) || (query.review && verdict === "review");
      })
    : view.ranked;
  const nearest = deciding && decided.length === 0 && view.ranked.length > 0;
  const items = sortOpportunities(
    nearest
      ? sortOpportunities(view.ranked, {
          key: leadingSort(query.filter.reading),
          direction: "desc",
        }).slice(0, NEAREST_ITEMS)
      : decided,
    effectiveSort(query),
  );
  // Sólo lo que se muestra trae su fila entera (`F15-03`).
  let shownRows;
  try {
    shownRows = await readShownOpportunities(
      evaluation.runId,
      query.showAll ? items : items.slice(0, FIRST_ITEMS),
    );
  } catch (error) {
    console.error(
      "listings read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  const { items: shown, displayOf, passingSinceOf } = shownRows;
  const lookup: ListingLookup = {
    addressOf: (key) => displayOf(key)?.address ?? null,
    barrioNameOf: (key) => (key === null ? null : (names.get(key) ?? null)),
    photoOf: (key) => displayOf(key)?.photoUrl ?? null,
    portalsOf: (key) => shownPortals(key, displayOf(key)?.portals),
    proposalOf: (key) => displayOf(key)?.proposal ?? null,
    tagsOf: (key) => displayOf(key)?.sellerTags ?? [],
    passingSinceOf,
  };

  return (
    <div className="flex flex-col gap-5">
      <VisitRecorder readAt={readAt} />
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
      />

      <section aria-labelledby="ranked-title" className="flex flex-col gap-3">
        <h2
          id="ranked-title"
          className={nearest ? "text-base font-semibold" : "sr-only"}
        >
          {nearest ? "Nada pasa: lo más cerca" : "Lista"}
        </h2>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ningún aviso en esta vista.
          </p>
        ) : query.view === "table" ? (
          <OpportunityTable items={shown} lookup={lookup} query={query} />
        ) : (
          <OpportunityCards items={shown} lookup={lookup} query={query} />
        )}
        {shown.length < items.length ? (
          <Link
            href={opportunityHref(query, { showAll: true }) as Route}
            scroll={false}
            className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
          >
            Ver las {items.length.toLocaleString("es-AR")}
          </Link>
        ) : null}
      </section>

      <p className="numeric text-xs text-muted-foreground">
        Remax · barrido desde{" "}
        {summary.coverageStart === null ? (
          "—"
        ) : (
          <time dateTime={summary.coverageStart}>
            {formatDateTime(summary.coverageStart)}
          </time>
        )}{" "}
        · evaluado{" "}
        <time dateTime={evaluation.evaluatedAt}>
          {formatDateTime(evaluation.evaluatedAt)}
        </time>
        {view.unranked.length === 0
          ? null
          : ` · ${view.unranked.length.toLocaleString("es-AR")} sin precio, superficie o parecidos para valuar`}
      </p>
    </div>
  );
}
