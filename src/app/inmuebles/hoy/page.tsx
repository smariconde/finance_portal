import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  loadBarrioCatalog,
  loadBarrioNeighbors,
  type BarrioCatalogEntry,
} from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import {
  loadListingMarket,
  unitProposalOf,
  type ListingMarketReading,
} from "@/modules/real-estate/application/listing-market";
import {
  HOME_ALERT_DAYS,
  HOME_SEARCH_VERSION,
  type HomeSearch,
} from "@/modules/real-estate/domain/home-search";
import type { ExclusionProposal } from "@/modules/real-estate/domain/listing-exclusion";
import {
  readThesesToday,
  type ThesisReading,
} from "@/modules/real-estate/application/listing-theses";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import {
  readPortfolioView,
  type PortfolioRow,
} from "@/modules/real-estate/application/portfolio-view";
import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import { DEAL_STRESS_VERSION } from "@/modules/real-estate/domain/deal-stress";
import {
  CONFIDENCE_CHECKS,
  LISTING_CONFIDENCE_VERSION,
  type ConfidenceCheck,
  type ListingConfidence,
} from "@/modules/real-estate/domain/listing-confidence";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  FIRST_THESIS_PROPOSAL,
  REAL_ESTATE_THESIS_VERSION,
} from "@/modules/real-estate/domain/real-estate-thesis";
import {
  THESIS_TODAY_VERSION,
  type ThesisRow,
} from "@/modules/real-estate/domain/thesis-today";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { HomeCard } from "../_components/home-card";
import { barrioLabel } from "../_components/listing-format";
import { LocationRefresh } from "../_components/location-refresh";
import { ListingsUnavailable } from "../_components/listings-unavailable";
import { SaleObjectMark } from "../_components/sale-object-mark";
import { PortfolioAlertBadge } from "../_components/portfolio-alert-badge";
import {
  THESIS_DEAL_KIND_LABELS,
  STAGE_LABELS,
} from "../_components/portfolio-labels";
import { RealEstateNav } from "../_components/real-estate-nav";
import { ThesisEditor } from "../_components/thesis-editor";
import { ThesisRowActions } from "../_components/thesis-row-actions";
import {
  VERDICT_STYLE,
  VerdictCard,
  VerdictGrid,
  readStressVerdict,
} from "../_components/verdict-card";

export const metadata: Metadata = {
  title: "Hoy | Inmuebles | Portal Financiero",
  description:
    "Por tesis, lo que pasa, lo que se negocia y lo que cambió en lo que sigo.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${integer.format(value)}`;
const percent = (fraction: number) =>
  `${integer.format(Math.round(fraction * 100))} %`;

const CHECK_LABELS: Readonly<Record<ConfidenceCheck, string>> = {
  location_precise: "Ubicación precisa",
  condition_known: "Estado publicado",
  detail_seen: "Ficha vista",
  photos: "Fotos",
  surfaces_coherent: "Superficies coherentes",
};

/**
 * «Hoy» (`F13-17`): las tesis del owner contra el mercado de hoy. Primero lo
 * que cambió en lo que sigue; después, por tesis, lo que pasa el caso con un
 * mercado peor y lo que casi pasa, con la baja que necesita. Sólo lee lo
 * guardado; seguir, descartar y las tesis se escriben con sus acciones.
 */
export default async function TodayPage() {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La vista Hoy" />;
  }
  return (
    <PageContainer>
      <PageHeader
        id="hoy-title"
        title="Inmuebles"
        nav={
          <div className="flex flex-wrap items-center gap-1">
            <RealEstateNav current="today" />
            <InfoTip title="Cómo se lee" wide>
              <p>
                <strong>Pasa</strong>: cierra a lo que piden, con la obra 25 %
                más cara: 15 % anual en dólares si se vende, 8 % neto si se
                alquila. <strong>A negociar</strong>: cierra bajando hasta el
                umbral de la tesis.
              </p>
              <p>
                Lo descartado no vuelve salvo que baje. Lo que pasa o se negocia
                sin ficha se le pide al barrido. Los cinco puntos son cuánto se
                sabe del aviso.
              </p>
              <p>
                <strong>Vivir</strong> lista todas las casas: la barra es la
                compra con gastos más la obra en tres alcances —en negrita la
                que sugiere el estado—; la raya, comprarla con esa obra ya
                hecha. <strong>Oportunidad</strong>: pide menos que el p25 de
                las parecidas. Entró o Bajó: en los últimos {HOME_ALERT_DAYS}{" "}
                días.
              </p>
              <p className="text-xs">
                {THESIS_TODAY_VERSION} · {DEAL_STRESS_VERSION} ·{" "}
                {LISTING_CONFIDENCE_VERSION} · {REAL_ESTATE_THESIS_VERSION} ·{" "}
                {HOME_SEARCH_VERSION}
              </p>
            </InfoTip>
          </div>
        }
      />
      {/* Una casa recién capturada no tiene barrio hasta ubicarla (`F13-12`). */}
      <LocationRefresh />
      <Suspense
        fallback={<RouteLoading label="Leyendo las tesis" shape="list" />}
      >
        <Today />
      </Suspense>
    </PageContainer>
  );
}

async function Today() {
  const readAt = new Date().toISOString();
  let readings: ThesisReading[];
  let changes: PortfolioRow[];
  let catalog: readonly BarrioCatalogEntry[];
  let archived: number;
  let market: ListingMarketReading;
  try {
    const locationStore = getLocationStore();
    const [
      loadedMarket,
      locations,
      rates,
      neighbors,
      landValues,
      portfolio,
      theses,
      barrios,
    ] = await Promise.all([
      loadListingMarket(getListingStore(), readAt),
      locationStore.listListingLocations(),
      readUsdArsRates(readAt),
      loadBarrioNeighbors(locationStore),
      loadLandValues(locationStore),
      getPortfolioStore().listAll(),
      getThesisStore().listLatest(),
      loadBarrioCatalog(locationStore),
    ]);
    market = loadedMarket;
    const valuation = readListingValuation({
      market,
      locations,
      rates,
      neighbors,
      landValues,
    });
    readings = readThesesToday({
      theses,
      market,
      valuation,
      locations,
      rates,
      now: readAt,
      neighbors,
      portfolio,
      landValues,
    });
    changes = readPortfolioView({
      portfolio,
      market,
      valuation,
      locations,
    }).rows.filter(
      (row) =>
        row.alerts.length > 0 &&
        row.stage !== "discarded" &&
        row.stage !== "purchased",
    );
    catalog = barrios;
    archived = theses.filter((thesis) => thesis.archived).length;
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "today read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }

  const nameOf = new Map(
    catalog.map((entry) => [entry.barrioKey, barrioLabel(entry.name)]),
  );
  return (
    <div className="flex flex-col gap-8">
      {changes.length === 0 ? null : <FollowedChanges rows={changes} />}

      {readings.length === 0 ? (
        <section
          aria-labelledby="nueva-tesis-title"
          className="flex flex-col gap-3"
        >
          <h2 id="nueva-tesis-title" className="text-base font-semibold">
            Primera tesis
          </h2>
          {catalog.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Falta la capa de barrios: se baja al abrir Oportunidades.
            </p>
          ) : (
            <ThesisEditor
              thesisId={null}
              initial={FIRST_THESIS_PROPOSAL}
              catalog={catalog}
            />
          )}
        </section>
      ) : (
        readings.map((reading) => (
          <ThesisSection
            key={reading.thesis.thesisId}
            reading={reading}
            nameOf={nameOf}
            catalog={catalog}
            market={market}
          />
        ))
      )}

      {readings.length === 0 ? null : (
        <Fold
          summary={<span className="text-sm font-medium">Nueva tesis</span>}
        >
          <ThesisEditor
            thesisId={null}
            initial={{ ...FIRST_THESIS_PROPOSAL, name: "", barrios: [] }}
            catalog={catalog}
          />
        </Fold>
      )}
      {archived === 0 ? null : (
        <p className="text-xs text-muted-foreground">
          {archived === 1
            ? "1 tesis archivada"
            : `${archived} tesis archivadas`}
        </p>
      )}
    </div>
  );
}

function FollowedChanges({ rows }: { readonly rows: readonly PortfolioRow[] }) {
  return (
    <section aria-labelledby="sigo-title" className="flex flex-col gap-2">
      <h2 id="sigo-title" className="text-base font-semibold">
        Cambios en lo que sigo
      </h2>
      <ul className="divide-y rounded-lg border">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
          >
            <Link
              href={`/inmuebles/${row.key}` as Route}
              className="min-w-0 font-medium underline-offset-4 hover:underline"
            >
              {row.address ?? "Sin dirección publicada"}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {[PROPERTY_TYPE_LABELS[row.propertyType], row.barrio]
                  .filter((part) => part !== null)
                  .join(" · ")}{" "}
                · {STAGE_LABELS[row.stage]}
              </span>
            </Link>
            <span className="flex flex-wrap gap-1">
              {row.alerts.map((alert) => (
                <PortfolioAlertBadge key={alert.kind} alert={alert} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ThesisSection({
  reading,
  nameOf,
  catalog,
  market,
}: {
  readonly reading: ThesisReading;
  readonly nameOf: ReadonlyMap<string, string>;
  readonly catalog: readonly BarrioCatalogEntry[];
  readonly market: ListingMarketReading;
}) {
  const { thesis, today, homes } = reading;
  const titleId = `tesis-${thesis.thesisId}`;
  const unavailable = Object.values(today.counts.unavailable).reduce(
    (total, count) => total + (count ?? 0),
    0,
  );
  const decided = [...today.passes, ...today.almost];
  // Si nada pasa, lo más cerca: el «No» de cada tarjeta dice cuánto le falta.
  const rows = decided.length > 0 ? decided : today.nearest;
  const range =
    thesis.priceMinUsd === null && thesis.priceMaxUsd === null
      ? null
      : thesis.priceMinUsd === null
        ? `hasta ${money(thesis.priceMaxUsd!)}`
        : thesis.priceMaxUsd === null
          ? `desde ${money(thesis.priceMinUsd)}`
          : `${money(thesis.priceMinUsd)}–${integer.format(thesis.priceMaxUsd)}`;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 id={titleId} className="text-lg font-semibold tracking-tight">
            {thesis.name}
          </h2>
          <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {homes === null ? (
              <>
                <VerdictCount verdict="passes" value={today.passes.length} />
                <VerdictCount verdict="almost" value={today.almost.length} />
              </>
            ) : (
              <HomeCounts homes={homes} />
            )}
          </dl>
          <InfoTip title="La tesis" className="-ml-2">
            <dl className="flex flex-col gap-1">
              <Count
                label="Barrios"
                value={`${thesis.barrios.map((key) => nameOf.get(key) ?? key).join(", ")}${
                  thesis.includeNeighbors
                    ? ` y ${integer.format(reading.barrios.length - thesis.barrios.length)} vecinos`
                    : ""
                }`}
              />
              {homes === null ? (
                <>
                  <Count
                    label="A negociar"
                    value={`hasta −${percent(thesis.almostWithin)}`}
                  />
                  <Count label="Entran" value={today.counts.matching} />
                  <Count label="Piden más baja" value={today.counts.beyond} />
                  <Count label="Sin caso" value={unavailable} />
                  <Count label="Descartadas" value={today.counts.discarded} />
                  <Count label="Sin ficha" value={today.verify.length} />
                </>
              ) : (
                <>
                  <Count label="Descartadas" value={homes.counts.discarded} />
                  <Count label="Sin ficha" value={homes.verify.length} />
                </>
              )}
            </dl>
          </InfoTip>
        </div>
        <p className="numeric text-sm text-muted-foreground">
          {[
            THESIS_DEAL_KIND_LABELS[thesis.dealKind],
            thesis.propertyTypes
              .map((type) => PROPERTY_TYPE_LABELS[type])
              .join(", "),
            range,
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        </p>
      </div>

      {homes !== null && homes.rows.length > 0 ? (
        <VerdictGrid label={thesis.name}>
          {homes.rows.map((home) => (
            <HomeCard
              key={home.unitKey}
              home={home}
              barrio={nameOf.get(home.barrio) ?? home.barrio}
              marks={
                <RowMarks
                  row={home}
                  proposal={unitProposalOf(market, home.key)}
                />
              }
              actions={
                <ThesisRowActions listing={home.key} stage={home.stage} />
              }
            />
          ))}
        </VerdictGrid>
      ) : homes !== null || rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nada por ahora.</p>
      ) : (
        <VerdictGrid label={thesis.name}>
          {rows.map((row) => (
            <VerdictCard
              key={row.unitKey}
              listing={row.key}
              address={row.address}
              meta={[
                PROPERTY_TYPE_LABELS[row.propertyType],
                row.barrio === null
                  ? null
                  : (nameOf.get(row.barrio) ?? row.barrio),
                `${daysListedLabel(row)} d`,
              ]}
              reading={readStressVerdict(row.stress, {
                almostWithin: thesis.almostWithin,
              })}
              priceUsd={row.priceUsd}
              band={null}
              marks={
                <RowMarks
                  row={row}
                  proposal={unitProposalOf(market, row.key)}
                />
              }
              actions={<ThesisRowActions listing={row.key} stage={row.stage} />}
            />
          ))}
        </VerdictGrid>
      )}

      <Fold summary={<span className="text-sm font-medium">Editar tesis</span>}>
        <ThesisEditor
          thesisId={thesis.thesisId}
          initial={thesis}
          catalog={catalog}
        />
      </Fold>
    </section>
  );
}

function Count({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number | string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt>{label}</dt>
      <dd className="numeric text-right font-medium text-foreground">
        {typeof value === "number" ? integer.format(value) : value}
      </dd>
    </div>
  );
}

function HomeCounts({ homes }: { readonly homes: HomeSearch }) {
  const { opportunities, entered, dropped } = homes.counts;
  const items = [
    { label: "Casas", value: homes.rows.length, tone: "" },
    { label: "Oportunidades", value: opportunities, tone: "text-positive" },
    { label: "Entraron", value: entered, tone: "text-info" },
    { label: "Bajaron", value: dropped, tone: "text-info" },
  ].filter((item, index) => index === 0 || item.value > 0);
  return items.map((item) => (
    <div key={item.label} className="flex items-center gap-1">
      <dt className={item.tone}>{item.label}</dt>
      <dd className="numeric font-semibold">{integer.format(item.value)}</dd>
    </div>
  ));
}

function VerdictCount({
  verdict,
  value,
}: {
  readonly verdict: "passes" | "almost";
  readonly value: number;
}) {
  const { icon: Icon, text, label } = VERDICT_STYLE[verdict];
  return (
    <div className="flex flex-wrap items-center gap-1">
      <dt className={cn("flex items-center gap-1", text)}>
        <Icon aria-hidden="true" className="size-4" />
        {verdict === "passes" && value !== 1 ? "Pasan" : label}
      </dt>
      <dd className="numeric font-semibold">{integer.format(value)}</dd>
    </div>
  );
}

function RowMarks({
  row,
  proposal,
}: {
  readonly row: Pick<ThesisRow, "key" | "confidence" | "discard">;
  readonly proposal: ExclusionProposal | null;
}) {
  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1.5">
      <ConfidenceMarks confidence={row.confidence} />
      {row.confidence.missing.includes("detail_seen") ? (
        <Badge variant="outline">Sin ficha</Badge>
      ) : null}
      {row.discard?.returned ? (
        <Badge
          variant="outline"
          className="numeric border-info-border bg-info-surface text-info"
        >
          Volvió · −{percent(row.discard.drop ?? 0)}
        </Badge>
      ) : null}
      {proposal === null ? null : (
        <SaleObjectMark proposal={proposal} listing={row.key} />
      )}
    </div>
  );
}

function ConfidenceMarks({
  confidence,
}: {
  readonly confidence: ListingConfidence;
}) {
  const missing = new Set(confidence.missing);
  return (
    <span
      role="img"
      aria-label={
        missing.size === 0
          ? "Los cinco controles del dato pasan"
          : `Falta: ${confidence.missing.map((check) => CHECK_LABELS[check].toLowerCase()).join(", ")}`
      }
      className="flex items-center gap-1"
      title={
        missing.size === 0
          ? "Ubicación, estado, ficha, fotos y superficies"
          : `Falta: ${confidence.missing.map((check) => CHECK_LABELS[check].toLowerCase()).join(", ")}`
      }
    >
      {CONFIDENCE_CHECKS.map((check) => (
        <span
          key={check}
          className={cn(
            "size-2 rounded-full",
            missing.has(check)
              ? "border border-muted-foreground/60"
              : "bg-foreground/70",
          )}
        />
      ))}
      <span
        aria-hidden="true"
        className="numeric ml-1 text-xs text-muted-foreground"
      >
        {confidence.passed.length}/5
      </span>
    </span>
  );
}
