import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import {
  loadBarrioCatalog,
  type BarrioCatalogEntry,
} from "@/modules/real-estate/application/barrio-neighbors";
import {
  NO_TODAY_LISTING,
  type EvaluationToday,
  type StoredThesisReading,
} from "@/modules/real-estate/application/evaluation-today";
import {
  HOME_ALERT_DAYS,
  HOME_SEARCH_VERSION,
  type HomeSearch,
} from "@/modules/real-estate/domain/home-search";
import type { ExclusionProposal } from "@/modules/real-estate/domain/listing-exclusion";
import type { PortfolioRow } from "@/modules/real-estate/application/portfolio-view";
import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import { DEAL_STRESS_VERSION } from "@/modules/real-estate/domain/deal-stress";
import {
  CONFIDENCE_CHECKS,
  LISTING_CONFIDENCE_VERSION,
  type ConfidenceCheck,
  type ListingConfidence,
} from "@/modules/real-estate/domain/listing-confidence";
import type { PriceCut } from "@/modules/real-estate/domain/listing-price-history";
import { shownPortals } from "@/modules/real-estate/domain/listing-portals";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  filterOpportunities,
  NO_FILTER,
  OPPORTUNITY_PARAMETERS,
  sortOpportunities,
} from "@/modules/real-estate/domain/opportunity-ranking";
import {
  FIRST_THESIS_PROPOSAL,
  REAL_ESTATE_THESIS_VERSION,
} from "@/modules/real-estate/domain/real-estate-thesis";
import {
  THESIS_TODAY_VERSION,
  type ThesisRow,
} from "@/modules/real-estate/domain/thesis-today";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";

import {
  readEvaluatedMarket,
  type EvaluatedMarket,
} from "@/server/real-estate/read-evaluated-market";

import { AttentionList } from "../_components/attention-list";
import { figuresOf } from "../_components/deal-figures";
import { EvaluationRefresh } from "../_components/evaluation-refresh";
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
import { PortalMarks } from "../_components/portal-marks";
import { PriceCutBadge } from "../_components/price-cut-badge";
import { RealEstateNav } from "../_components/real-estate-nav";
import { ThesisEditor } from "../_components/thesis-editor";
import { ThesisRowActions } from "../_components/thesis-row-actions";
import { VisitRecorder } from "../_components/visit-recorder";
import {
  VERDICT_STYLE,
  VerdictCard,
  VerdictGrid,
  readStressVerdict,
} from "../_components/verdict-card";

export const metadata: Metadata = {
  title: "Hoy | Inmuebles | Torii Financiero",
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
 * «Hoy» (`F13-17`): qué cambió y cómo van las tesis del owner. Primero lo que
 * cambió en lo que sigue; después las novedades del mercado (`F15-25`); y por tesis, lo que pasa el caso con un
 * mercado peor y lo que casi pasa, con la baja que necesita. Lee lo que
 * publicó la última corrida de evaluación (`F15-03`, tramo 2), unos KB; seguir,
 * descartar y las tesis se escriben con sus acciones y encolan otra corrida.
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
                <strong>Pasa</strong>: deja lo que le pedís a lo que piden, aun
                con la obra más cara. <strong>A negociar</strong>: lo deja
                bajando hasta el umbral de la tesis.
              </p>
              <p>
                <strong>Novedades</strong>: lo que pasa o se negocia y cambió en
                los últimos {OPPORTUNITY_PARAMETERS.recentDays} días: empezó a
                pasar, bajó o el barrido la vio por primera vez. Para buscar en
                todo el mercado, Oportunidades.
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
                las parecidas. Entró: en los últimos {HOME_ALERT_DAYS} días.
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

/** Lo que las tarjetas de «Hoy» buscan de un aviso o una casa. */
type TodayLookup = {
  readonly listing: (key: string) => EvaluationToday["listings"][string];
  readonly cutOf: (unitKey: string) => PriceCut | null;
};

function todayLookup(today: EvaluationToday): TodayLookup {
  return {
    listing: (key) => today.listings[key] ?? NO_TODAY_LISTING,
    cutOf: (unitKey) => today.cuts[unitKey] ?? null,
  };
}

async function Today() {
  const renderedAt = new Date().toISOString();
  let published;
  let evaluated: EvaluatedMarket | null;
  let catalog: readonly BarrioCatalogEntry[];
  let archived: number;
  let active: number;
  try {
    const [stored, index, theses, barrios] = await Promise.all([
      getEvaluationStore().readToday(),
      readEvaluatedMarket(renderedAt),
      getThesisStore().listLatest(),
      loadBarrioCatalog(getLocationStore()),
    ]);
    published = stored;
    evaluated = index;
    catalog = barrios;
    archived = theses.filter((thesis) => thesis.archived).length;
    active = theses.length - archived;
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "today read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  if (published === null)
    return <EvaluationRefresh evaluatedAt={null} renderedAt={renderedAt} />;

  const { today } = published;
  const lookup = todayLookup(today);
  const readings = today.theses;
  const changes = today.portfolio.rows.filter(
    (row) =>
      row.alerts.length > 0 &&
      row.stage !== "discarded" &&
      row.stage !== "purchased",
  );
  // Lo que ya sigue se cuenta arriba, con su etapa.
  const followed = new Set(changes.map((row) => row.key));
  const market = evaluated === null ? null : noveltiesOf(evaluated, followed);
  const nameOf = new Map(
    catalog.map((entry) => [entry.barrioKey, barrioLabel(entry.name)]),
  );
  // Una tesis recién creada aparece con la corrida que la evalúa.
  const firstThesis = readings.length === 0 && active === 0;
  return (
    <div className="flex flex-col gap-8">
      <VisitRecorder readAt={renderedAt} />
      <EvaluationRefresh
        evaluatedAt={published.evaluatedAt}
        renderedAt={renderedAt}
      />
      {changes.length === 0 ? null : <FollowedChanges rows={changes} />}
      {market === null ? null : (
        <AttentionList
          {...market}
          addressOf={(key) => evaluated!.entryOf(key)?.address ?? null}
          barrioNameOf={(key) =>
            key === null ? null : (nameOf.get(key) ?? null)
          }
          portalsOf={(key) =>
            shownPortals(key, evaluated!.entryOf(key)?.portals)
          }
        />
      )}

      {firstThesis ? (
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
            lookup={lookup}
          />
        ))
      )}

      {firstThesis ? null : (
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
      <p className="numeric text-xs text-muted-foreground">
        Evaluado{" "}
        <time dateTime={published.evaluatedAt}>
          {formatDateTime(published.evaluatedAt)}
        </time>
      </p>
    </div>
  );
}

/** Las novedades a la vista antes de «Ver todas». */
const FIRST_NOVELTIES = 6;

/** Las novedades del mercado, con las cuentas de Oportunidades sin filtrar. */
function noveltiesOf(
  { reading }: EvaluatedMarket,
  followed: ReadonlySet<string>,
) {
  const { ranked, summary } = filterOpportunities(reading, {
    ...NO_FILTER,
    focus: "attention",
  });
  return {
    items: sortOpportunities(
      ranked.filter((item) => !followed.has(item.key)),
      { key: "novedad", direction: "desc" },
    ).slice(0, FIRST_NOVELTIES),
    total: summary.attention,
    cuts: summary.recent.price_cut,
    sinceVisit: summary.sinceVisit,
  };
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
            <span className="flex min-w-0 items-center gap-2">
              <PortalMarks portals={shownPortals(row.key, row.portals)} />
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
            </span>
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
  lookup,
}: {
  readonly reading: StoredThesisReading;
  readonly nameOf: ReadonlyMap<string, string>;
  readonly catalog: readonly BarrioCatalogEntry[];
  readonly lookup: TodayLookup;
}) {
  const { thesis, today, homes } = reading;
  const titleId = `tesis-${thesis.thesisId}`;
  const unavailable = Object.values(today.counts.unavailable).reduce(
    (total, count) => total + (count ?? 0),
    0,
  );
  const photoOf = (key: string) => lookup.listing(key).photoUrl;
  const portalsOf = (key: string) =>
    shownPortals(key, lookup.listing(key).portals);
  const decided = [...today.passes, ...today.almost];
  // Si nada pasa, lo más cerca: el «No» de cada tarjeta dice cuánto le falta.
  const rows = decided.length > 0 ? decided : today.nearest;
  // Con al menos una foto hay lugar para todas; si no, para ninguna.
  const photos = (homes?.rows ?? rows).some((row) => photoOf(row.key) !== null);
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
                  <Count label="A revisar" value={today.counts.review} />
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
              photo={photos ? photoOf(home.key) : undefined}
              portals={portalsOf(home.key)}
              marks={
                <RowMarks
                  row={home}
                  proposal={lookup.listing(home.key).proposal}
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
              reading={readStressVerdict(
                row.stress,
                {
                  almostWithin: thesis.almostWithin,
                  title: row.title,
                  areaEstimate: row.areaEstimate,
                },
                { figures: figuresOf(row.bestUse, row.stress.kind) },
              )}
              priceUsd={row.priceUsd}
              band={null}
              cut={lookup.cutOf(row.unitKey)}
              photo={photos ? photoOf(row.key) : undefined}
              portals={portalsOf(row.key)}
              marks={
                <RowMarks
                  row={row}
                  proposal={lookup.listing(row.key).proposal}
                  cut={lookup.cutOf(row.unitKey)}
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
  cut = null,
}: {
  readonly row: Pick<ThesisRow, "key" | "confidence" | "discard">;
  readonly proposal: ExclusionProposal | null;
  /** La tarjeta de una casa para vivir ya muestra la suya. */
  readonly cut?: PriceCut | null;
}) {
  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1.5">
      <ConfidenceMarks confidence={row.confidence} />
      {cut === null ? null : (
        <PriceCutBadge fraction={cut.fraction} at={cut.at} />
      )}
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
