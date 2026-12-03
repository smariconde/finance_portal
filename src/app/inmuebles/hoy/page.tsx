import { CircleAlert, CircleCheck } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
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
import {
  DEAL_STRESS_VERSION,
  STRESS_VALUE_QUANTILES,
  STRESS_WORKS_FACTORS,
} from "@/modules/real-estate/domain/deal-stress";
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

import { ListingsUnavailable } from "../_components/listings-unavailable";
import { SaleObjectMark } from "../_components/sale-object-mark";
import { PortfolioAlertBadge } from "../_components/portfolio-alert-badge";
import {
  THESIS_DEAL_KIND_LABELS,
  DISCARD_LABELS,
  STAGE_LABELS,
} from "../_components/portfolio-labels";
import { RealEstateNav } from "../_components/real-estate-nav";
import { ThesisEditor } from "../_components/thesis-editor";
import { ThesisRowActions } from "../_components/thesis-row-actions";

export const metadata: Metadata = {
  title: "Hoy | Inmuebles | Portal Financiero",
  description:
    "Por tesis, lo que pasa, lo que casi pasa y lo que cambió en lo que sigo.",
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

const QUANTILE_LABELS = { p25: "p25", p50: "p50", p75: "p75" } as const;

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
        nav={<RealEstateNav current="today" />}
        lead={
          <>
            Lo que pasa mis tesis hoy
            <InfoTip title="Cómo se lee «Hoy»" wide>
              <p>
                Pasa: el caso cierra con la casa terminada al p50 de su banda y
                la obra un 25 % más cara. Desarrollo: el departamento nuevo al
                p50 y la obra +25 %.
              </p>
              <p>
                Casi pasa: la baja que necesita para cerrar ahí no supera el
                umbral de la tesis. Los seis cuadros son p25, p50 y p75 por la
                obra al costo y +25 %; lleno, cierra.
              </p>
              <p>
                Lo descartado no vuelve salvo que su precio baje. Lo que pasa o
                casi pasa sin ficha se le pide al barrido.
              </p>
              <p className="numeric text-xs text-muted-foreground">
                {THESIS_TODAY_VERSION} · {DEAL_STRESS_VERSION} ·{" "}
                {LISTING_CONFIDENCE_VERSION} · {REAL_ESTATE_THESIS_VERSION}
              </p>
            </InfoTip>
          </>
        }
      />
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

  const nameOf = new Map(catalog.map((entry) => [entry.barrioKey, entry.name]));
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
  const { thesis, today } = reading;
  const titleId = `tesis-${thesis.thesisId}`;
  const unavailable = Object.values(today.counts.unavailable).reduce(
    (total, count) => total + (count ?? 0),
    0,
  );
  const rows = [...today.passes, ...today.almost];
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
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {thesis.name}
        </h2>
        <ul className="flex flex-wrap gap-1.5" aria-label="Qué busca la tesis">
          <li>
            <Badge variant="outline">
              {THESIS_DEAL_KIND_LABELS[thesis.dealKind]}
            </Badge>
          </li>
          <li>
            <Badge variant="outline">
              {thesis.propertyTypes
                .map((type) => PROPERTY_TYPE_LABELS[type])
                .join(", ")}
            </Badge>
          </li>
          {range === null ? null : (
            <li>
              <Badge variant="outline" className="numeric">
                {range}
              </Badge>
            </li>
          )}
          <li>
            <Badge variant="outline" className="numeric">
              Casi: hasta −{percent(thesis.almostWithin)}
            </Badge>
          </li>
        </ul>
        <p className="text-sm text-muted-foreground">
          {thesis.barrios.map((key) => nameOf.get(key) ?? key).join(", ")}
          {thesis.includeNeighbors
            ? ` y ${integer.format(reading.barrios.length - thesis.barrios.length)} que los tocan`
            : ""}
        </p>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Count label="Pasan" value={today.passes.length} strong />
          <Count label="Casi" value={today.almost.length} strong />
          <Count label="Piden más baja" value={today.counts.beyond} />
          <Count label="Sin caso" value={unavailable} />
          <Count label="Descartadas" value={today.counts.discarded} />
          <Count label="A verificar" value={today.verify.length} />
        </dl>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Hoy nada pasa ni casi pasa en {integer.format(today.counts.matching)}{" "}
          {today.counts.matching === 1 ? "unidad" : "unidades"} de la tesis.
        </p>
      ) : (
        <ThesisTable
          rows={rows}
          nameOf={nameOf}
          name={thesis.name}
          showKind={thesis.dealKind === "best_use"}
          proposalOf={(key) => unitProposalOf(market, key)}
        />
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
  strong = false,
}: {
  readonly label: string;
  readonly value: number;
  readonly strong?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("numeric", strong && "font-semibold")}>
        {integer.format(value)}
      </dd>
    </div>
  );
}

function ThesisTable({
  rows,
  nameOf,
  name,
  showKind,
  proposalOf,
}: {
  readonly rows: readonly ThesisRow[];
  readonly name: string;
  readonly nameOf: ReadonlyMap<string, string>;
  /** La tesis pide el mejor uso: cada fila dice cuál es. */
  readonly showKind: boolean;
  /** Lo que la regla cree que no es una venta (`F13-26`). */
  readonly proposalOf: (key: string) => ExclusionProposal | null;
}) {
  return (
    <Table containerLabel={`Tabla de la tesis ${name}`}>
      <caption className="sr-only">
        {name}: unidades que pasan o casi pasan la tesis: precio, máximo de
        compra en el escenario estricto, escenarios que cierran, confianza del
        dato y acciones
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Aviso</TableHead>
          <TableHead scope="col">Resultado</TableHead>
          <TableHead scope="col" className="text-right">
            Precio
          </TableHead>
          <TableHead scope="col" className="text-right">
            Máx. estricto
          </TableHead>
          <TableHead scope="col">Escenarios</TableHead>
          <TableHead scope="col">Dato</TableHead>
          <TableHead scope="col" className="text-right">
            <span className="sr-only">Acciones</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.unitKey}>
            <TableCell className="max-w-64 whitespace-normal">
              <Link
                href={`/inmuebles/${row.key}` as Route}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {row.address ?? "Sin dirección publicada"}
              </Link>
              <span className="numeric block text-xs text-muted-foreground">
                {[
                  PROPERTY_TYPE_LABELS[row.propertyType],
                  row.barrio === null
                    ? null
                    : (nameOf.get(row.barrio) ?? row.barrio),
                  daysListedLabel(row),
                  row.percentile === null
                    ? null
                    : `p${integer.format(row.percentile)}`,
                ]
                  .filter((part) => part !== null)
                  .join(" · ")}
              </span>
              <ProposalMark proposal={proposalOf(row.key)} listing={row.key} />
            </TableCell>
            <TableCell className="whitespace-normal">
              <Outcome row={row} showKind={showKind} />
            </TableCell>
            <TableCell className="numeric text-right">
              {money(row.priceUsd)}
            </TableCell>
            <TableCell className="numeric text-right">
              {money(row.stress.strict.maxPurchaseUsd)}
            </TableCell>
            <TableCell>
              <ScenarioGrid row={row} />
            </TableCell>
            <TableCell>
              <ConfidenceMarks confidence={row.confidence} />
            </TableCell>
            <TableCell className="text-right">
              <ThesisRowActions listing={row.key} stage={row.stage} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ProposalMark({
  proposal,
  listing,
}: {
  readonly proposal: ExclusionProposal | null;
  readonly listing: string;
}) {
  if (proposal === null) return null;
  return (
    <span className="mt-1 block">
      <SaleObjectMark proposal={proposal} listing={listing} />
    </span>
  );
}

function Outcome({
  row,
  showKind,
}: {
  readonly row: ThesisRow;
  readonly showKind: boolean;
}) {
  const verify = row.confidence.missing.includes("detail_seen");
  return (
    <span className="flex flex-wrap items-center gap-1">
      {row.stress.passes ? (
        <Badge
          variant="outline"
          className="gap-1 border-positive-border bg-positive-surface text-positive"
        >
          <CircleCheck aria-hidden="true" className="size-3.5" />
          Pasa
        </Badge>
      ) : (
        <Badge
          variant="outline"
          className="numeric gap-1 border-warning-border bg-warning-surface text-warning"
        >
          <CircleAlert aria-hidden="true" className="size-3.5" />
          Casi · baja −{percent(row.stress.requiredDrop)}
        </Badge>
      )}
      {showKind ? (
        <Badge variant="outline">
          {THESIS_DEAL_KIND_LABELS[row.stress.kind]}
        </Badge>
      ) : null}
      {row.discard?.returned ? (
        <Badge variant="outline" className="numeric">
          Volvió · −{percent(row.discard.drop ?? 0)}
          {row.discard.reason === null
            ? ""
            : ` · ${DISCARD_LABELS[row.discard.reason].toLowerCase()}`}
        </Badge>
      ) : null}
      {verify ? (
        <Badge variant="outline" className="text-info">
          Verificar
        </Badge>
      ) : null}
    </span>
  );
}

/** Seis cuadros: valor terminado p25/p50/p75 por obra al costo y +25 %. */
function ScenarioGrid({ row }: { readonly row: ThesisRow }) {
  const { scenarios, closing } = row.stress;
  return (
    <span className="flex items-center gap-2">
      <span
        role="img"
        aria-label={`Cierra en ${closing} de ${scenarios.length} escenarios`}
        className="grid grid-cols-3 gap-0.5"
      >
        {STRESS_WORKS_FACTORS.map((works) =>
          STRESS_VALUE_QUANTILES.map((value) => {
            const scenario = scenarios.find(
              (item) => item.value === value && item.worksFactor === works,
            )!;
            return (
              <span
                key={`${works}-${value}`}
                title={`${QUANTILE_LABELS[value]}, obra ${works === 1 ? "al costo" : "+25 %"}: máx. ${money(scenario.maxPurchaseUsd)}`}
                className={cn(
                  "size-3 rounded-[2px] border",
                  scenario.closes
                    ? "border-positive-border bg-positive-fill"
                    : "border-border bg-muted",
                )}
              />
            );
          }),
        )}
      </span>
      <span
        aria-hidden="true"
        className="numeric text-xs text-muted-foreground"
      >
        {closing}/{scenarios.length}
      </span>
    </span>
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
