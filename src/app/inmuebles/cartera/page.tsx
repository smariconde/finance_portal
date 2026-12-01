import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import {
  PORTFOLIO_VIEW_VERSION,
  readPortfolioView,
  type PortfolioAlert,
  type PortfolioRow,
} from "@/modules/real-estate/application/portfolio-view";
import {
  LISTING_PORTFOLIO_VERSION,
  PORTFOLIO_STAGES,
} from "@/modules/real-estate/domain/listing-portfolio";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { formatListingPrice } from "../_components/listing-format";
import { ListingsUnavailable } from "../_components/listings-unavailable";
import { SCOPE_LABELS, STAGE_LABELS } from "../_components/portfolio-labels";
import { RealEstateNav } from "../_components/real-estate-nav";

export const metadata: Metadata = {
  title: "Cartera | Inmuebles | Portal Financiero",
  description:
    "Los avisos que sigo, con su etapa, sus visitas y lo que cambió desde que los sigo.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

type SearchParams = Record<string, string | string[] | undefined>;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const signedPercent = (fraction: number) =>
  `${fraction > 0 ? "+" : fraction < 0 ? "−" : ""}${new Intl.NumberFormat(
    "es-AR",
    { maximumFractionDigits: 1 },
  ).format(Math.abs(fraction) * 100)} %`;
const shortDate = (on: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${on.slice(0, 10)}T00:00:00Z`));

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * La cartera del owner (`F13-10`): los avisos que sigue, de lo que está en
 * juego a lo descartado, con lo que cambió desde que los sigue. Sólo lee lo
 * guardado; la etapa y las visitas se anotan en la ficha.
 */
export default async function PortfolioPage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La cartera" />;
  }
  return (
    <PageContainer>
      <PageHeader
        id="cartera-title"
        title="Inmuebles"
        nav={<RealEstateNav current="portfolio" />}
        lead={
          <>
            Los avisos que sigo
            <InfoTip title="Qué marca la cartera">
              <p>
                Precio movido: contra el que pedía cuando lo empecé a seguir, en
                la misma moneda. Dado de baja: la ficha lo confirmó, nunca por
                dejar de verlo.
              </p>
              <p>
                Obra: la que piden las visitas a los casos de vivir y remodelar.
                La etapa y las visitas se anotan en la ficha.
              </p>
              <p className="numeric text-xs text-muted-foreground">
                {PORTFOLIO_VIEW_VERSION} · {LISTING_PORTFOLIO_VERSION}
              </p>
            </InfoTip>
          </>
        }
      />
      <Suspense
        fallback={<RouteLoading label="Leyendo la cartera" shape="list" />}
      >
        <Portfolio searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}

function AlertBadge({ alert }: { readonly alert: PortfolioAlert }) {
  switch (alert.kind) {
    case "removed":
      return (
        <Badge
          variant="outline"
          className="border-negative-border bg-negative-surface text-negative"
        >
          Dado de baja {shortDate(alert.at)}
        </Badge>
      );
    case "price_moved":
      return (
        <Badge
          variant="outline"
          className={cn(
            "numeric",
            alert.fraction < 0
              ? "border-positive-border bg-positive-surface text-positive"
              : "border-warning-border bg-warning-surface text-warning",
          )}
        >
          {alert.fraction < 0 ? "Bajó" : "Subió"}{" "}
          {signedPercent(alert.fraction)}
        </Badge>
      );
    case "relisted":
      return (
        <Badge variant="outline">
          Republicado{alert.count > 1 ? ` ×${alert.count}` : ""}
        </Badge>
      );
    case "not_seen":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          No visto desde {shortDate(alert.since)}
        </Badge>
      );
  }
}

function PortfolioTable({ rows }: { readonly rows: readonly PortfolioRow[] }) {
  return (
    <Table>
      <caption className="sr-only">
        Avisos de la cartera: etapa, precio, percentil en su banda, última
        visita, obra y cambios desde que los sigo
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Aviso</TableHead>
          <TableHead scope="col">Etapa</TableHead>
          <TableHead scope="col" className="text-right">
            Precio
          </TableHead>
          <TableHead scope="col" className="text-right">
            Percentil
          </TableHead>
          <TableHead scope="col">Visita</TableHead>
          <TableHead scope="col">Cambios</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.key}
            className={cn(
              (row.stage === "discarded" || !row.active) &&
                "text-muted-foreground",
            )}
          >
            <TableCell className="max-w-64 whitespace-normal">
              <Link
                href={`/inmuebles/${row.key}` as Route}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {row.address ?? "Sin dirección publicada"}
              </Link>
              <span className="block text-xs text-muted-foreground">
                {[PROPERTY_TYPE_LABELS[row.propertyType], row.barrio]
                  .filter((part) => part !== null)
                  .join(" · ")}
              </span>
            </TableCell>
            <TableCell>
              {STAGE_LABELS[row.stage]}
              {row.stageSince === null ? null : (
                <span className="numeric block text-xs text-muted-foreground">
                  desde {formatDateTime(row.stageSince)}
                </span>
              )}
            </TableCell>
            <TableCell className="numeric text-right">
              {row.price === null
                ? "Consultar"
                : formatListingPrice(row.price.amount, row.price.currency)}
            </TableCell>
            <TableCell className="numeric text-right">
              {row.percentile === null
                ? "—"
                : `p${integer.format(row.percentile)}`}
            </TableCell>
            <TableCell className="whitespace-normal">
              {row.lastVisit === null ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <>
                  <time dateTime={row.lastVisit.on} className="numeric">
                    {shortDate(row.lastVisit.on)}
                  </time>
                  {row.lastVisit.count > 1 ? (
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      · {row.lastVisit.count} visitas
                    </span>
                  ) : null}
                  {row.scope === null ? null : (
                    <span className="block text-xs text-muted-foreground">
                      Obra: {SCOPE_LABELS[row.scope.scope].toLowerCase()}
                    </span>
                  )}
                </>
              )}
            </TableCell>
            <TableCell className="whitespace-normal">
              {row.alerts.length === 0 ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <span className="flex flex-wrap gap-1">
                  {row.alerts.map((alert) => (
                    <AlertBadge key={alert.kind} alert={alert} />
                  ))}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function Portfolio({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const showDiscarded = single(params.ver) === "todos";
  const readAt = new Date().toISOString();
  let view;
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
    view = readPortfolioView({ portfolio, market, valuation, locations });
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "portfolio read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }

  if (view.rows.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        La cartera está vacía. Un aviso entra con «Seguir» o al anotar una
        visita en su ficha.{" "}
        <Link
          href="/inmuebles"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Ver oportunidades
        </Link>
      </p>
    );

  const shown = showDiscarded
    ? view.rows
    : view.rows.filter((row) => row.stage !== "discarded");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {PORTFOLIO_STAGES.map((stage) => (
            <div key={stage} className="flex items-baseline gap-1.5">
              <dt className="text-muted-foreground">{STAGE_LABELS[stage]}</dt>
              <dd className="numeric font-semibold">
                {integer.format(view.counts[stage])}
              </dd>
            </div>
          ))}
        </dl>
        {view.counts.discarded === 0 ? null : (
          <Link
            href={
              (showDiscarded
                ? "/inmuebles/cartera"
                : "/inmuebles/cartera?ver=todos") as Route
            }
            scroll={false}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {showDiscarded
              ? "Ocultar descartados"
              : `Mostrar descartados (${view.counts.discarded})`}
          </Link>
        )}
      </div>
      <PortfolioTable rows={shown} />
    </div>
  );
}
