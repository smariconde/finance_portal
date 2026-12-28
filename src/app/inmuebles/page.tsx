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
import { PORTAL_LABELS } from "@/modules/real-estate/domain/listing-view";
import { AVM_COMPARABLE_VERSION } from "@/modules/real-estate/domain/avm-comparable";
import { BEST_USE_VERSION } from "@/modules/real-estate/domain/best-use";
import { isCandidate } from "@/modules/real-estate/domain/best-use-verdict";
import { DEAL_STRESS_VERSION } from "@/modules/real-estate/domain/deal-stress";
import {
  comparePendingDetails,
  PENDING_DETAILS_PARAMETERS,
} from "@/modules/real-estate/domain/pending-details";
import {
  effectiveSort,
  leadingSort,
  opportunityHref,
  parseOpportunityQuery,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  OPPORTUNITY_PARAMETERS,
  OPPORTUNITY_RANKING_VERSION,
  filterOpportunities,
  isDetailPending,
  needsAttention,
  opportunityVerdict,
  sortOpportunities,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import {
  publishedPortals,
  readEvaluatedMarket,
  readPortalUrls,
  readShownOpportunities,
  type EvaluatedMarket,
} from "@/server/real-estate/read-evaluated-market";

import { AttentionList } from "./_components/attention-list";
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
import { PendingDetailsList } from "./_components/pending-details-list";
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
/** Las novedades a la vista antes de «Ver todas». */
const ATTENTION_ITEMS = 6;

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
                Las novedades son de los últimos{" "}
                {OPPORTUNITY_PARAMETERS.recentDays} días. «Apareció» es la
                primera vez que la vio el barrido; «Nuevo», que además se
                publicó hace poco. Cada casa entra una vez, al precio más bajo
                que se pide por ella. Ordena; no recomienda.
              </p>
              <p>
                <strong>Falta la ficha</strong>: el listado no dijo la
                superficie, así que no se puede valuar. Si abrís el aviso en el
                perfil Inmuebles se captura sola; si no, el barrido va por el
                mismo orden.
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
  if (query.filter.focus === "detail_pending")
    return (
      <>
        <EvaluationRefresh
          evaluatedAt={evaluation.evaluatedAt}
          renderedAt={readAt}
        />
        <PendingDetails
          evaluated={evaluated}
          query={query}
          view={view}
          names={names}
        />
      </>
    );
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
  // Con un foco elegido la lista ya es lo que se pidió mirar.
  const attention = deciding
    ? sortOpportunities(view.ranked.filter(needsAttention), {
        key: "novedad",
        direction: "desc",
      })
    : [];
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
  const recentOf = new Map(items.map((item) => [item.key, item.recent]));
  const lookup: ListingLookup = {
    addressOf: (key) => displayOf(key)?.address ?? null,
    barrioNameOf: (key) => (key === null ? null : (names.get(key) ?? null)),
    photoOf: (key) => displayOf(key)?.photoUrl ?? null,
    portalsOf: (key) => shownPortals(key, displayOf(key)?.portals),
    proposalOf: (key) => displayOf(key)?.proposal ?? null,
    tagsOf: (key) => displayOf(key)?.sellerTags ?? [],
    passingSinceOf,
    appearedOf: (key) =>
      recentOf.get(key)?.find((mark) => mark.kind === "appeared")?.at ?? null,
  };
  const portals = publishedPortals(reading);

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
        portals={portals}
      />
      <AttentionList
        items={attention.slice(0, ATTENTION_ITEMS)}
        total={attention.length}
        query={query}
        addressOf={(key) => evaluated.entryOf(key)?.address ?? null}
        barrioNameOf={lookup.barrioNameOf}
        portalsOf={(key) => shownPortals(key, evaluated.entryOf(key)?.portals)}
      />

      <section aria-labelledby="ranked-title" className="flex flex-col gap-3">
        <h2
          id="ranked-title"
          className={
            nearest || attention.length > 0
              ? "text-base font-semibold"
              : "sr-only"
          }
        >
          {nearest
            ? "Nada pasa: lo más cerca"
            : attention.length > 0
              ? "Todo lo que pasa o se negocia"
              : "Lista"}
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
        {portals.map((portal) => PORTAL_LABELS[portal]).join(", ")} · barrido
        desde{" "}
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

/** Las casas que sólo esperan su ficha, en el orden en que conviene leerlas. */
async function PendingDetails({
  evaluated,
  query,
  view,
  names,
}: {
  readonly evaluated: EvaluatedMarket;
  readonly query: OpportunityQuery;
  readonly view: ReturnType<typeof filterOpportunities>;
  readonly names: ReturnType<typeof labelledBarrios>;
}) {
  const { evaluation, reading } = evaluated;
  const items = view.unranked
    .filter(isDetailPending)
    .toSorted(comparePendingDetails);
  const shown = query.showAll ? items : items.slice(0, FIRST_ITEMS);
  let urls: ReadonlyMap<string, string>;
  try {
    urls = await readPortalUrls(
      evaluation.runId,
      shown.map((item) => item.key),
    );
  } catch (error) {
    console.error(
      "listings read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  return (
    <div className="flex flex-col gap-5">
      <OpportunityToolbar
        query={query}
        summary={view.summary}
        reading={reading}
        hiddenReview={view.hiddenReview}
        barrios={barrioOptions(names)}
        portals={publishedPortals(reading)}
      />
      <section aria-labelledby="pending-title" className="flex flex-col gap-3">
        <div>
          <h2 id="pending-title" className="text-base font-semibold">
            Falta la ficha para valuarlas
          </h2>
          <p className="text-sm text-muted-foreground">
            Primero las que menos piden contra las del mismo tipo y dormitorios
            en su barrio y los que lo tocan (
            {PENDING_DETAILS_PARAMETERS.minPeers} o más).
          </p>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ningún aviso en esta vista.
          </p>
        ) : (
          <PendingDetailsList
            items={shown}
            addressOf={(key) => evaluated.entryOf(key)?.address ?? null}
            barrioNameOf={(key) =>
              key === null ? null : (names.get(key) ?? null)
            }
            portalUrlOf={(key) => urls.get(key) ?? null}
          />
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
    </div>
  );
}
