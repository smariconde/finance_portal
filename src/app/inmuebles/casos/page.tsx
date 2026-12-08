import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { SectionNav } from "@/app/_components/section-nav";
import { formatDateTime } from "@/app/_components/trading-format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { servesRealData } from "@/modules/configuration/domain/config-health";
import { readAllDeals } from "@/modules/real-estate/application/listing-deals";
import {
  parseOpportunityQuery,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import { matchesListingScope } from "@/modules/real-estate/domain/opportunity-ranking";
import { loadListingMarket } from "@/modules/real-estate/application/listing-market";
import { loadBarrioNeighbors } from "@/modules/real-estate/application/barrio-neighbors";
import { loadLandValues } from "@/modules/real-estate/application/land-values";
import { readListingValuation } from "@/modules/real-estate/application/listing-valuation";
import type { DealGap } from "@/modules/real-estate/domain/deal-cases";
import { DEAL_PARAMETERS_VERSION } from "@/modules/real-estate/domain/deal-parameters";
import {
  DEALS_SUMMARY_VERSION,
  SUMMARY_KINDS,
  summarizeDeals,
  type DealSummary,
  type SummaryKind as DealKind,
} from "@/modules/real-estate/domain/deals-summary";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { readUsdArsRates } from "@/server/real-estate/usd-ars-rates";

import { ListingsUnavailable } from "../_components/listings-unavailable";
import { OpportunityFilters } from "../_components/opportunity-controls";
import { RealEstateNav } from "../_components/real-estate-nav";

export const metadata: Metadata = {
  title: "Casos | Inmuebles | Portal Financiero",
  description:
    "Vivir, flip, desarrollo, ampliar y cochera de todos los avisos de venta, ordenados por su cifra.",
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

const FIRST_ROWS = 50;

type SearchParams = Record<string, string | string[] | undefined>;

const KIND_PARAM: Readonly<Record<string, DealKind>> = {
  vivir: "livein",
  flip: "flip",
  desarrollo: "develop",
  ampliar: "expand",
  cochera: "parking",
};
const PARAM_OF: Readonly<Record<DealKind, string>> = {
  livein: "vivir",
  flip: "flip",
  develop: "desarrollo",
  expand: "ampliar",
  parking: "cochera",
};
const KIND_LABELS: Readonly<Record<DealKind, string>> = {
  livein: "Vivir",
  flip: "Flip",
  develop: "Desarrollo",
  expand: "Ampliar",
  parking: "Cochera",
};
const FAVORABLE_LABELS: Readonly<Record<DealKind, string>> = {
  livein: "remodelar sale menos que comprarla terminada",
  flip: "con ganancia",
  develop: "con oferta máxima igual o mayor al precio",
  expand: "con precio máximo igual o mayor al pedido",
  parking: "con precio máximo igual o mayor al pedido",
};
const SCOPE_LABELS = {
  finishes: "Lavado de cara",
  systems: "Cocina y baños",
  full: "Integral",
} as const;
const GAP_LABELS: Readonly<Record<DealGap, string>> = {
  no_price: "sin precio",
  no_covered_area: "sin superficie cubierta",
  fx_unavailable: "sin tipo de cambio",
  finished_band_unavailable: "su tipo no tiene banda",
  new_band_unavailable: "sin banda de departamentos o sin barrio",
  no_apartment_market: "sin departamentos en venta en el barrio ni la zona",
  horizontal_property_unit: "unidad en PH",
  no_own_lot: "sin lote propio",
  no_location: "sin ubicación",
  lot_too_large: "lote de más de 2.500 m²: un loteo, no un edificio",
  land_area_missing: "sin superficie de terreno",
  zoning_unknown: "zonificación desconocida",
  fos_not_published: "sin FOS publicado",
  fot_and_height_not_published: "sin FOT ni altura",
  housing_not_admitted: "la zona no admite departamentos",
  no_yard_surplus: "sin lugar en el patio",
  units_leave_nothing: "las unidades no dejan",
  no_parking_market: "sin cocheras en venta en la zona",
  no_rent_market: "sin alquileres en la zona",
  lot_too_small: "lote para menos de 10 plazas",
  not_applicable: "no aplica",
};

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const money = (value: number) =>
  `${value < 0 ? "−" : ""}USD ${integer.format(Math.abs(value))}`;
const signedMoney = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}USD ${integer.format(Math.abs(value))}`;
const signedPercent = (fraction: number) =>
  `${fraction > 0 ? "+" : fraction < 0 ? "−" : ""}${integer.format(Math.round(Math.abs(fraction) * 100))} %`;
const percent = (fraction: number) =>
  `${fraction < 0 ? "−" : ""}${oneDecimal.format(Math.abs(fraction) * 100)} %`;
const times = (value: number) => `${oneDecimal.format(value)}×`;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** La URL de los casos con el filtro de la vista (tipo, barrio, rango). */
function hrefFor(
  kind: DealKind,
  review: boolean,
  all: boolean,
  query: OpportunityQuery,
): string {
  const search = new URLSearchParams({ caso: PARAM_OF[kind] });
  if (review) search.set("revisar", "1");
  if (all) search.set("ver", "todos");
  const { filter } = query;
  if (filter.propertyType !== null) search.set("tipo", filter.propertyType);
  if (filter.barrio !== null) search.set("barrio", filter.barrio);
  if (filter.minUsd !== null) search.set("desde", String(filter.minUsd));
  if (filter.maxUsd !== null) search.set("hasta", String(filter.maxUsd));
  return `/inmuebles/casos?${search.toString()}`;
}

/**
 * Todos los casos en una vista (`F13-08`, `deals-summary-1.1.0`): vivir, flip,
 * desarrollo y ampliar de cada aviso de venta, ordenados por su cifra, para no abrir
 * aviso por aviso. Sólo lee lo guardado y calcula al leer.
 */
export default async function DealsPage({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="Los casos" />;
  }
  return (
    <PageContainer>
      <PageHeader
        id="casos-title"
        title="Inmuebles"
        nav={<RealEstateNav current="deals" />}
        lead={
          <>
            Los casos de todos los avisos de venta, por su cifra
            <InfoTip title="Cómo se ordena">
              <p>
                Vivir: lo que sale remodelar contra comprarla terminada, de la
                que más ahorra a la que más cuesta. Flip: margen anual.
                Desarrollo y ampliar: oferta máxima sobre lo que piden.
              </p>
              <p>
                Cada casa entra una vez. Los avisos que piden menos de la mitad
                del p25 de su banda suelen ser errores de carga: quedan afuera
                salvo que los muestres.
              </p>
            </InfoTip>
          </>
        }
      />
      <Suspense
        fallback={<RouteLoading label="Calculando los casos" shape="list" />}
      >
        <Deals searchParams={searchParams} />
      </Suspense>
    </PageContainer>
  );
}

async function Deals({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const kind = KIND_PARAM[single(params.caso) ?? ""] ?? "livein";
  const review = single(params.revisar) === "1";
  const all = single(params.ver) === "todos";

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
      rows: readAllDeals({
        market,
        valuation,
        locations,
        rates,
        now: readAt,
        neighbors,
        landValues,
        portfolio,
      }),
    };
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer host, puerto o SQL (`TM-02`).
    console.error(
      "deals read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <ListingsUnavailable />;
  }
  const { market, locations, rows } = loaded;
  const names = new Map<string, string>();
  for (const location of locations.values())
    if (location.barrio !== null)
      names.set(location.barrio.barrioKey, location.barrio.name);
  // El foco es de la lista de oportunidades: acá no aplica.
  const parsed = parseOpportunityQuery(params, new Set(names.keys()));
  const query: OpportunityQuery = {
    ...parsed,
    filter: { ...parsed.filter, focus: null },
  };
  const summary = summarizeDeals({
    kind,
    rows: rows.filter((row) => matchesListingScope(row, query.filter)),
    includeFarBelow: review,
  });
  const barrioOptions = [...names]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const keep: Record<string, string> = { caso: PARAM_OF[kind] };
  if (review) keep.revisar = "1";
  const shown = all ? summary.ranked : summary.ranked.slice(0, FIRST_ROWS);
  const addressOf = (key: string) =>
    market.listings.get(key)?.revisions.at(-1)?.facts.addressDeclared ??
    "Sin dirección publicada";
  const barrioOf = (key: string) => locations.get(key)?.barrio?.name ?? null;
  const gaps = Object.entries(summary.gaps) as [DealGap, number][];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionNav
          label="Caso"
          current={kind}
          items={SUMMARY_KINDS.map((key) => ({
            key,
            label: KIND_LABELS[key],
            href: hrefFor(key, review, false, query),
          }))}
        />
        <Link
          href={hrefFor(kind, !review, all, query) as Route}
          scroll={false}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {review
            ? "Ocultar precios a revisar"
            : `Mostrar precios a revisar (${summary.hiddenFarBelow})`}
        </Link>
      </div>

      <OpportunityFilters
        query={query}
        barrios={barrioOptions}
        path="/inmuebles/casos"
        keep={keep}
      />

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-card px-3 py-2 ring-1 ring-foreground/10">
          <dt className="text-xs font-medium text-muted-foreground">
            Calculados
          </dt>
          <dd className="numeric text-xl font-semibold">
            {integer.format(summary.ranked.length)}
          </dd>
        </div>
        <div className="rounded-lg bg-card px-3 py-2 ring-1 ring-foreground/10">
          <dt className="text-xs font-medium text-muted-foreground">A favor</dt>
          <dd className="flex flex-col">
            <span className="numeric text-xl font-semibold">
              {integer.format(summary.favorable)}
            </span>
            <span className="text-xs text-muted-foreground">
              {FAVORABLE_LABELS[kind]}
            </span>
          </dd>
        </div>
        <div className="col-span-2 rounded-lg bg-card px-3 py-2 ring-1 ring-foreground/10 sm:col-span-1">
          <dt className="text-xs font-medium text-muted-foreground">
            Sin calcular
          </dt>
          <dd className="flex flex-col">
            <span className="numeric text-xl font-semibold">
              {integer.format(gaps.reduce((sum, [, n]) => sum + n, 0))}
            </span>
            <span className="text-xs text-muted-foreground">
              {gaps.length === 0
                ? "ninguno"
                : gaps
                    .map(
                      ([gap, n]) => `${GAP_LABELS[gap]} ${integer.format(n)}`,
                    )
                    .join(" · ")}
            </span>
          </dd>
        </div>
      </dl>

      <DealsTable
        summary={summary}
        rows={shown}
        addressOf={addressOf}
        barrioOf={barrioOf}
      />

      {!all && summary.ranked.length > FIRST_ROWS ? (
        <Link
          href={hrefFor(kind, review, true, query) as Route}
          scroll={false}
          className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Ver los {integer.format(summary.ranked.length)}
        </Link>
      ) : null}

      <p className="numeric text-xs text-muted-foreground">
        Remax · leído <time dateTime={readAt}>{formatDateTime(readAt)}</time> ·{" "}
        <code className="font-mono">{DEALS_SUMMARY_VERSION}</code> ·{" "}
        <code className="font-mono">{DEAL_PARAMETERS_VERSION}</code> · los
        parámetros y sus fuentes están en cada aviso
      </p>
    </div>
  );
}

function ListingCell({
  listingKey,
  address,
  meta,
  review,
}: {
  readonly listingKey: string;
  readonly address: string;
  readonly meta: string;
  /** Pide menos de la mitad del p25: probablemente un error del aviso. */
  readonly review: boolean;
}) {
  return (
    <TableCell className="max-w-44 sm:max-w-64">
      <Link
        href={`/inmuebles/${listingKey}` as Route}
        className="block truncate font-medium underline-offset-4 hover:underline"
      >
        {address}
      </Link>
      <span className="block truncate text-xs text-muted-foreground">
        {meta}
      </span>
      {review ? (
        <span className="block text-xs font-medium text-warning">
          Precio a revisar
        </span>
      ) : null}
    </TableCell>
  );
}

function DealsTable({
  summary,
  rows,
  addressOf,
  barrioOf,
}: {
  readonly summary: DealSummary<DealKind>;
  readonly rows: DealSummary<DealKind>["ranked"];
  readonly addressOf: (key: string) => string;
  readonly barrioOf: (key: string) => string | null;
}) {
  const metaOf = (row: (typeof rows)[number]["row"]) => {
    const barrio = barrioOf(row.key);
    return `${PROPERTY_TYPE_LABELS[row.propertyType]}${barrio === null ? "" : ` · ${barrio}`}`;
  };
  const right = "numeric text-right whitespace-nowrap";
  const caption = `${KIND_LABELS[summary.kind]}: casos ordenados, tabla desplazable`;

  if (summary.kind === "livein") {
    return (
      <Table containerLabel={caption}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Aviso</TableHead>
            <TableHead scope="col" className="text-right">
              Diferencia
            </TableHead>
            <TableHead scope="col" className="text-right">
              Pide
            </TableHead>
            <TableHead scope="col">Alcance</TableHead>
            <TableHead scope="col" className="text-right">
              Obra
            </TableHead>
            <TableHead scope="col" className="text-right">
              Terminada
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, result, score }) => {
            const live = result as Extract<
              typeof result,
              { readonly defaultScope: unknown }
            >;
            const scope = live.scopes.find(
              (item) => item.scope === live.defaultScope,
            )!;
            return (
              <TableRow key={row.key}>
                <ListingCell
                  listingKey={row.key}
                  address={addressOf(row.key)}
                  meta={metaOf(row)}
                  review={row.farBelowBand}
                />
                <TableCell className={right}>
                  <span className="font-medium">
                    {signedMoney(scope.differenceUsd)}
                  </span>
                  {score === null ? null : (
                    <span className="block text-xs text-muted-foreground">
                      {signedPercent(score)}
                    </span>
                  )}
                </TableCell>
                <TableCell className={right}>
                  {row.priceUsd === null ? "—" : money(row.priceUsd)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {SCOPE_LABELS[live.defaultScope]}
                  {live.conditionKnown ? "" : "*"}
                </TableCell>
                <TableCell className={right}>
                  {money(scope.remodelUsd)}
                </TableCell>
                <TableCell className={right}>
                  {money(scope.alternativeUsd)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
        <caption className="caption-bottom pt-2 text-left text-xs text-muted-foreground">
          * Estado no publicado: reciclaje por defecto. Terminada: comprarla al
          p75 de su banda, con gastos.
        </caption>
      </Table>
    );
  }

  if (summary.kind === "flip") {
    return (
      <Table containerLabel={caption}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Aviso</TableHead>
            <TableHead scope="col" className="text-right">
              Margen anual
            </TableHead>
            <TableHead scope="col" className="text-right">
              Pide
            </TableHead>
            <TableHead scope="col" className="text-right">
              Costo total
            </TableHead>
            <TableHead scope="col" className="text-right">
              Venta neta
            </TableHead>
            <TableHead scope="col" className="text-right">
              Ganancia
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, result }) => {
            const flip = result as Extract<
              typeof result,
              { readonly annualMargin: unknown }
            >;
            return (
              <TableRow key={row.key}>
                <ListingCell
                  listingKey={row.key}
                  address={addressOf(row.key)}
                  meta={metaOf(row)}
                  review={row.farBelowBand}
                />
                <TableCell className={`${right} font-medium`}>
                  {flip.annualMargin === null
                    ? "—"
                    : percent(flip.annualMargin)}
                </TableCell>
                <TableCell className={right}>
                  {row.priceUsd === null ? "—" : money(row.priceUsd)}
                </TableCell>
                <TableCell className={right}>
                  {money(flip.totalCostUsd)}
                </TableCell>
                <TableCell className={right}>
                  {money(flip.netSaleUsd)}
                </TableCell>
                <TableCell className={right}>
                  {signedMoney(flip.profitUsd)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  if (summary.kind === "expand") {
    return (
      <Table containerLabel={caption}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Aviso</TableHead>
            <TableHead scope="col" className="text-right">
              Sobre lo que pide
            </TableHead>
            <TableHead scope="col" className="text-right">
              Pide
            </TableHead>
            <TableHead scope="col" className="text-right">
              Unidades
            </TableHead>
            <TableHead scope="col" className="text-right">
              Dejan
            </TableHead>
            <TableHead scope="col" className="text-right">
              Precio máximo
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, result, score }) => {
            const expand = result as Extract<
              typeof result,
              { readonly unitsContributionUsd: unknown }
            >;
            return (
              <TableRow key={row.key}>
                <ListingCell
                  listingKey={row.key}
                  address={addressOf(row.key)}
                  meta={metaOf(row)}
                  review={row.farBelowBand}
                />
                <TableCell className={`${right} font-medium`}>
                  {score === null ? "—" : times(score)}
                </TableCell>
                <TableCell className={right}>
                  {row.priceUsd === null ? "—" : money(row.priceUsd)}
                </TableCell>
                <TableCell className={right}>
                  {integer.format(expand.plan.units)}
                  <span className="block text-xs text-muted-foreground">
                    {integer.format(expand.plan.newM2)} m²
                  </span>
                </TableCell>
                <TableCell className={right}>
                  {signedMoney(expand.unitsContributionUsd)}
                </TableCell>
                <TableCell className={right}>
                  {money(expand.maxPurchaseUsd)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  if (summary.kind === "parking") {
    return (
      <Table containerLabel={caption}>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Aviso</TableHead>
            <TableHead scope="col" className="text-right">
              Sobre lo que pide
            </TableHead>
            <TableHead scope="col" className="text-right">
              Pide
            </TableHead>
            <TableHead scope="col" className="text-right">
              Plazas
            </TableHead>
            <TableHead scope="col" className="text-right">
              Rinde
            </TableHead>
            <TableHead scope="col" className="text-right">
              Precio máximo
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, result, score }) => {
            const parking = result as Extract<
              typeof result,
              { readonly spaces: unknown }
            >;
            return (
              <TableRow key={row.key}>
                <ListingCell
                  listingKey={row.key}
                  address={addressOf(row.key)}
                  meta={metaOf(row)}
                  review={row.farBelowBand}
                />
                <TableCell className={`${right} font-medium`}>
                  {score === null ? "—" : times(score)}
                </TableCell>
                <TableCell className={right}>
                  {row.priceUsd === null ? "—" : money(row.priceUsd)}
                </TableCell>
                <TableCell className={right}>
                  {integer.format(parking.spaces)}
                  <span className="block text-xs text-muted-foreground">
                    {parking.roofed ? "con techo" : "descubierta"}
                  </span>
                </TableCell>
                <TableCell className={right}>
                  {percent(parking.yieldOnCost)}
                </TableCell>
                <TableCell className={right}>
                  {money(parking.maxPurchaseUsd)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  return (
    <Table containerLabel={caption}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Aviso</TableHead>
          <TableHead scope="col" className="text-right">
            Sobre lo que pide
          </TableHead>
          <TableHead scope="col" className="text-right">
            Pide
          </TableHead>
          <TableHead scope="col" className="text-right">
            Construible
          </TableHead>
          <TableHead scope="col" className="text-right">
            Incidencia
          </TableHead>
          <TableHead scope="col" className="text-right">
            Oferta máxima
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ row, result, score }) => {
          const develop = result as Extract<
            typeof result,
            { readonly maxOfferUsd: unknown }
          >;
          return (
            <TableRow key={row.key}>
              <ListingCell
                listingKey={row.key}
                address={addressOf(row.key)}
                meta={metaOf(row)}
                review={row.farBelowBand}
              />
              <TableCell className={`${right} font-medium`}>
                {score === null ? "—" : times(score)}
              </TableCell>
              <TableCell className={right}>
                {row.priceUsd === null ? "—" : money(row.priceUsd)}
              </TableCell>
              <TableCell className={right}>
                {integer.format(develop.buildableM2)} m²
              </TableCell>
              <TableCell className={right}>
                {develop.incidenceUsdPerM2 === null
                  ? "—"
                  : `${integer.format(develop.incidenceUsdPerM2)} USD/m²`}
                {develop.barrioIncidence === null ? null : (
                  <span className="block text-xs text-muted-foreground">
                    {develop.barrioIncidence.scope === "zone"
                      ? "zona"
                      : "barrio"}{" "}
                    {integer.format(develop.barrioIncidence.medianUsdPerM2)}
                  </span>
                )}
              </TableCell>
              <TableCell className={right}>
                {money(develop.maxOfferUsd)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
