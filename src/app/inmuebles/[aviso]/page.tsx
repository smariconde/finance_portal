import {
  Bath,
  BedDouble,
  Calculator,
  CalendarDays,
  Car,
  ChartNoAxesColumn,
  ChevronDown,
  ExternalLink,
  Handshake,
  History,
  LandPlot,
  MapPin,
  Receipt,
  Ruler,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { DataUnavailableNotice } from "@/app/_components/data-unavailable-notice";
import { InfoTip } from "@/app/_components/info-tip";
import { PageContainer, PageHeader } from "@/app/_components/page-frame";
import { RouteLoading } from "@/app/_components/route-loading";
import { RuntimeLockedNotice } from "@/app/_components/runtime-locked-notice";
import { ChangeIndicator } from "@/app/_components/stat-tile";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
  unitPhotoOf,
  unitPortalsOf,
  unitSellerTagsOf,
  type ListingMarketReading,
} from "@/modules/real-estate/application/listing-market";
import {
  bestUseOfDeals,
  fullWorksVerdict,
  readListingDeals,
  scopeOutcomes,
  unitRemodelScope,
  unitVisits,
  type ListingDeals,
} from "@/modules/real-estate/application/listing-deals";
import {
  foldPortfolio,
  type PortfolioState,
  type VisitScope,
} from "@/modules/real-estate/domain/listing-portfolio";
import type { StoredListingHistory } from "@/modules/real-estate/application/listing-store";
import {
  readListingNegotiation,
  type ListingNegotiation,
} from "@/modules/real-estate/application/listing-negotiation";
import {
  segmentOf,
  zonePairsOf,
  type ListingValuationReading,
} from "@/modules/real-estate/application/listing-valuation";
import type { ZonePairs } from "@/modules/real-estate/domain/zone-pairs";
import type { StoredListingLocation } from "@/modules/real-estate/application/location-store";
import {
  AMENITY_LABELS,
  CHANGE_LABELS,
  STATUS_CHANGE_LABELS,
  CONDITION_LABELS,
  LEGAL_FLAG_LABELS,
  LISTING_VIEW_VERSION,
  listingSlug,
  OPERATION_LABELS,
  PAGE_KIND_LABELS,
  PARSE_BASIS_LABELS,
  PORTAL_LABELS,
  PROPERTY_TYPE_LABELS,
  parseListingSlug,
  priceCuts,
  priceHistory,
  type PriceHistoryEntry,
} from "@/modules/real-estate/domain/listing-view";
import { dealLedger } from "@/modules/real-estate/domain/deal-ledger";
import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import type { ListingFacts } from "@/modules/real-estate/domain/listing-revisions";
import { formatPercent } from "@/modules/valuation/domain/display-format";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getNegotiationStore } from "@/server/persistence/get-negotiation-store";
import { loadRealEstate } from "@/server/real-estate/load-real-estate";

import {
  barrioLabel,
  formatArea,
  formatListingPrice,
} from "../_components/listing-format";
import { ListingPhoto } from "../_components/listing-photo";
import { LocationRefresh } from "../_components/location-refresh";
import { LocationSection } from "../_components/location-section";
import { FiguresTiles } from "../_components/deal-figures";
import { DealsSection } from "../_components/deals-section";
import { NegotiationSection } from "../_components/negotiation-section";
import { ExclusionControl } from "../_components/exclusion-control";
import { ListingStatusControl } from "../_components/listing-status-control";
import { PortfolioSection } from "../_components/portfolio-section";
import { PortalIcon } from "../_components/portal-marks";
import { PriceCutBadge } from "../_components/price-cut-badge";
import { ScopeSection } from "../_components/scope-section";
import { SellerTagBadges } from "../_components/seller-tags";
import { ReferenceValueSection } from "../_components/reference-value-section";
import {
  MarketSignals,
  SameHouseSection,
} from "../_components/same-house-section";
import { BreakevenTable } from "../_components/breakeven";
import { DEAL_KIND_LABELS } from "../_components/portfolio-labels";
import {
  RentVerdict,
  ScenarioTable,
  VerdictGauge,
  VerdictHeadline,
  readBestUseVerdict,
} from "../_components/verdict-card";
import { stressHeadline } from "../_components/verdict-labels";

export const metadata: Metadata = {
  title: "Aviso | Inmuebles | Torii Financiero",
  robots: { index: false },
};

/** Ver [ADR 0005](../../../../docs/architecture/adr/0005-request-time-runtime-boundary.md). */
export const instant = false;

type PageProps = { readonly params: Promise<{ aviso: string }> };

/**
 * La ficha de un aviso: abre con el veredicto de su mejor uso (`F13-21`) y
 * deja precio, cuentas, negociación, lugar e historial plegados. Sólo lee lo guardado; el
 * vínculo al portal abre la página original en otra pestaña.
 */
export default async function ListingPage({ params }: PageProps) {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) {
    return <RuntimeLockedNotice health={health} surface="La ficha del aviso" />;
  }
  const parsed = parseListingSlug(decodeURIComponent((await params).aviso));
  if (parsed === null) notFound();

  return (
    <Suspense
      fallback={<RouteLoading label="Cargando el aviso" shape="list" />}
    >
      <ListingSheet source={parsed.source} externalId={parsed.externalId} />
    </Suspense>
  );
}

async function ListingSheet({
  source,
  externalId,
}: {
  readonly source: Parameters<
    ReturnType<typeof getListingStore>["readListing"]
  >[0];
  readonly externalId: string;
}) {
  let listing: StoredListingHistory | null;
  let location: StoredListingLocation | null;
  try {
    [listing, location] = await Promise.all([
      getListingStore().readListing(source, externalId),
      getLocationStore().readListingLocation(source, externalId),
    ]);
  } catch (error) {
    console.error(
      "listing read failed",
      error instanceof Error ? error.name : typeof error,
    );
    return <DataUnavailableNotice surface="La ficha del aviso" />;
  }
  if (listing === null) notFound();

  // El mercado entero, para la misma casa y el historial de la unidad. Si no
  // se puede leer, la ficha se ve igual sin esas dos secciones.
  let market: ListingMarketReading | null = null;
  let valuation: ListingValuationReading | null = null;
  let zonePairs: ZonePairs | null = null;
  let deals: ListingDeals | null = null;
  let negotiation: ListingNegotiation | null = null;
  let portfolio: PortfolioState | null = null;
  let visitScope: VisitScope | null = null;
  const now = new Date().toISOString();
  try {
    const key = listingSlug(source, externalId);
    const [data, entries] = await Promise.all([
      loadRealEstate(now),
      getNegotiationStore().readEntries({ source, externalId }),
    ]);
    ({ market, valuation } = data);
    zonePairs = zonePairsOf(valuation, key, data.neighbors);
    deals = readListingDeals({ ...data, listingKey: key });
    // Las visitas de la casa, aunque se hayan anotado en otro aviso de la unidad.
    const visits = unitVisits(market, key, data.portfolio);
    portfolio = { ...foldPortfolio(data.portfolio.get(key) ?? []), visits };
    visitScope = unitRemodelScope(
      market,
      key,
      data.portfolio,
      market.listings.get(key)?.revisions.at(-1)?.facts.condition ?? "unknown",
    );
    negotiation = readListingNegotiation({
      ...data,
      listingKey: key,
      entries: entries ?? [],
      deals,
    });
  } catch (error) {
    console.error(
      "listing market read failed",
      error instanceof Error ? error.name : typeof error,
    );
  }
  const listingKey = listingSlug(listing.source, listing.externalId);
  // Un aviso que el owner excluyó (`F13-26`) no es mercado: la ficha muestra
  // lo publicado y la exclusión, nada de valor, casos ni negociación.
  const exclusion = market?.exclusions.get(listingKey) ?? null;
  const excluded = exclusion?.status === "excluded";
  // Sin exclusión ni sospecha es un botón más; con una, un aviso en la página.
  const plainExclusion = exclusion === null || exclusion.status === "kept";
  const unit = market?.units.unitOf.get(listingKey) ?? null;
  const unitHistory = unit === null ? undefined : market!.histories.get(unit);
  const unitStaleness = unit === null ? undefined : market!.staleness.get(unit);

  const latest = listing.revisions[listing.revisions.length - 1];
  const facts = latest.facts;
  // Dado de baja (`F13-33`). Si ningún otro aviso de la casa sigue publicado,
  // no hay qué comprar: la ficha deja lo publicado, el lugar y el historial.
  const removal =
    latest.status === "removed"
      ? { at: latest.observedAt, evidence: latest.removalEvidence }
      : null;
  const gone = removal !== null && (unitHistory?.removed ?? true);
  const offMarket = excluded || gone;
  const negotiated =
    negotiation !== null &&
    (negotiation.state.chosenCase !== null || negotiation.offers.length > 0);
  const history = priceHistory(listing.revisions);
  const cuts = priceCuts(history);
  const unitReading =
    valuation === null
      ? null
      : unitReadingOf(valuation, listingKey, facts.propertyType);
  const percentile = unitReading?.percentile ?? null;
  const unitBand = unitReading?.bandTotal ?? null;
  const valued = valuation?.units.get(listingKey);
  const estimated = valued?.areaEstimate === undefined ? null : valued;
  const best = deals === null ? null : bestUseOfDeals(deals);
  const verdict =
    deals === null
      ? null
      : readBestUseVerdict(best, {
          reasons: deals.quality.reasons,
          ifFullWorks: fullWorksVerdict(deals),
          title: deals.title,
          zonePairs: zonePairs ?? undefined,
          areaEstimate: estimated?.areaEstimate,
        });
  const rent = best?.rent ?? null;
  const usesFigure =
    best === null
      ? null
      : [...best.options, ...(rent === null ? [] : [rent])]
          .map(
            (option) =>
              `${DEAL_KIND_LABELS[option.kind]}: ${stressHeadline(option.stress).toLowerCase()}`,
          )
          .join(" · ") || null;
  const portal = PORTAL_LABELS[listing.source];
  // Dónde más está publicada: un enlace por portal.
  const elsewhere =
    market === null
      ? []
      : (unitPortalsOf(market, listingKey) ?? [])
          .filter((source) => source !== listing.source)
          .flatMap((source) => {
            const unit = market.units.unitOf.get(listingKey);
            const other = (
              unit === undefined ? [] : (market.units.members.get(unit) ?? [])
            )
              .map((key) => market.listings.get(key))
              .find(
                (item) =>
                  item?.source === source &&
                  item.revisions.at(-1)?.status === "active",
              );
            return other === undefined
              ? []
              : [{ source, url: other.canonicalUrl }];
          });
  const photo = market === null ? null : unitPhotoOf(market, listingKey);
  const sellerTags =
    market === null ? [] : unitSellerTagsOf(market, listingKey);
  const lastCut = unitHistory?.lastPriceCut ?? null;
  // Los escenarios salen del mejor uso en vivo: la lectura de la tarjeta los
  // deja afuera (`LeanStress`, `F15-03`).
  const scenarios =
    offMarket || verdict?.stress == null ? null : (best?.best?.stress ?? null);
  const bestLedger =
    deals === null || offMarket || best?.best == null
      ? null
      : dealLedger(best.best.kind, deals.context, deals.cases);

  return (
    <PageContainer>
      <PageHeader
        id="listing-title"
        title={facts.addressDeclared ?? "Sin dirección publicada"}
        lead={[
          PROPERTY_TYPE_LABELS[facts.propertyType],
          OPERATION_LABELS[facts.operation],
          facts.neighborhood,
          facts.agency,
        ]
          .filter((part): part is string => part !== null)
          .join(" · ")}
        actions={
          <>
            {removal === null && !excluded ? (
              <ListingStatusControl
                listing={listingKey}
                portal={portal}
                removal={null}
              />
            ) : null}
            {market !== null && plainExclusion && removal === null ? (
              <ExclusionControl listing={listingKey} state={exclusion} />
            ) : null}
            {[
              { source: listing.source, url: listing.canonicalUrl },
              ...elsewhere,
            ].map(({ source, url }) => (
              <a
                key={source}
                href={url}
                target="_blank"
                rel="noreferrer noopener"
                className={buttonVariants({ variant: "outline" })}
              >
                <PortalIcon portal={source} decorative />
                Ver en {PORTAL_LABELS[source]}
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            ))}
          </>
        }
      />

      {removal === null ? null : (
        <ListingStatusControl
          listing={listingKey}
          portal={portal}
          removal={removal}
        />
      )}

      {market === null || plainExclusion ? null : (
        <ExclusionControl listing={listingKey} state={exclusion} />
      )}

      <section
        aria-label="Veredicto"
        className="flex flex-col gap-5 rounded-xl bg-card p-4 shadow-xs ring-1 ring-foreground/10 md:p-6"
      >
        <div
          className={cn(
            "grid gap-x-8 gap-y-5 lg:items-center",
            photo === null
              ? scenarios !== null && "lg:grid-cols-[minmax(0,1fr)_22rem]"
              : scenarios === null
                ? "lg:grid-cols-[16rem_minmax(0,1fr)]"
                : "lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)_22rem]",
          )}
        >
          {photo === null ? null : (
            <ListingPhoto
              url={photo}
              className="aspect-9/5 w-full rounded-lg"
            />
          )}
          <div className="flex min-w-0 flex-col gap-4">
            {verdict === null || deals === null || offMarket ? (
              <p className="numeric text-3xl font-semibold tracking-tight">
                {formatListingPrice(facts.priceAmount, facts.priceCurrency)}
              </p>
            ) : (
              <>
                <VerdictHeadline reading={verdict} large />
                {deals.context.priceUsd === null ? (
                  <p className="numeric font-semibold">
                    {formatListingPrice(facts.priceAmount, facts.priceCurrency)}
                  </p>
                ) : (
                  <VerdictGauge
                    reading={verdict}
                    priceUsd={Math.round(deals.context.priceUsd)}
                    band={unitBand}
                    cut={lastCut}
                  />
                )}
                {rent === null ? null : (
                  <RentVerdict
                    stress={rent.stress}
                    reasons={deals.quality.reasons}
                  />
                )}
              </>
            )}
            {lastCut === null ? null : (
              <PriceCutBadge fraction={lastCut.fraction} at={lastCut.at} />
            )}
            {sellerTags.length === 0 ? null : (
              <ul
                aria-label="Dice el vendedor"
                className="flex flex-wrap gap-1"
              >
                <SellerTagBadges tags={sellerTags} />
              </ul>
            )}
          </div>
          {bestLedger === null ? null : (
            <FiguresTiles
              ledger={bestLedger}
              className="lg:order-last lg:col-span-full"
            />
          )}
          {scenarios === null ? null : (
            <div
              className={cn(
                "flex flex-col gap-4",
                photo !== null && "lg:col-span-2 xl:col-span-1",
              )}
            >
              <ScenarioTable stress={scenarios} />
              <BreakevenTable breakeven={best?.best?.breakeven} />
            </div>
          )}
        </div>
        {deals === null || offMarket ? null : (
          <ScopeSection
            listing={listingKey}
            context={deals.context}
            outcomes={scopeOutcomes(deals)}
          />
        )}
        <Facts facts={facts} estimatedAreaM2={estimated?.areaM2 ?? null} />
      </section>

      {portfolio === null || excluded ? null : (
        <PortfolioSection
          listing={listingKey}
          state={portfolio}
          visitScope={visitScope}
          today={todayInBuenosAires(now)}
        />
      )}

      <div className="divide-y rounded-xl ring-1 ring-foreground/10">
        {valuation === null || market === null || offMarket ? null : (
          <SheetFold
            icon={ChartNoAxesColumn}
            title="Precio"
            figure={
              percentile === null ? "sin banda" : `percentil ${percentile}`
            }
          >
            <ReferenceValueSection
              listingKey={listingKey}
              facts={facts}
              active={latest.status === "active"}
              valuation={valuation}
              zonePairs={zonePairs}
              addressOf={(key) =>
                market!.listings.get(key)?.revisions.at(-1)?.facts
                  .addressDeclared ?? null
              }
            />
          </SheetFold>
        )}

        {deals === null || offMarket ? null : (
          <SheetFold icon={Calculator} title="Cuentas" figure={usesFigure}>
            <DealsSection deals={deals} best={best?.best?.kind ?? null} />
          </SheetFold>
        )}

        {negotiation === null ||
        facts.operation !== "sale" ||
        excluded ||
        (gone && !negotiated) ? null : (
          <SheetFold
            icon={Handshake}
            title="Negociar"
            figure={
              negotiation.leverage.status === "computed"
                ? `retirada ${usd(negotiation.leverage.walkAway.usd)}`
                : null
            }
          >
            <NegotiationSection
              listing={listingKey}
              negotiation={negotiation}
              today={todayInBuenosAires(now)}
            />
          </SheetFold>
        )}

        <SheetFold
          icon={MapPin}
          title="Lugar"
          figure={
            location?.reading.barrio == null
              ? "sin ubicar"
              : barrioLabel(location.reading.barrio.name)
          }
        >
          <LocationRefresh />
          <LocationSection
            location={location}
            propertyType={facts.propertyType}
            landAreaM2={facts.landAreaM2}
          />
        </SheetFold>

        <SheetFold
          icon={History}
          title="Aviso"
          figure={
            unitHistory === undefined
              ? null
              : `${daysListedLabel(unitHistory)} días${cuts > 0 ? ` · ${cuts} ${cuts === 1 ? "baja" : "bajas"}` : ""}`
          }
        >
          {unitHistory === undefined || unitStaleness === undefined ? null : (
            <MarketSignals history={unitHistory} staleness={unitStaleness} />
          )}
          {market === null || excluded ? null : (
            <SameHouseSection listingKey={listingKey} market={market} />
          )}
          <section
            aria-labelledby="history-title"
            className="flex flex-col gap-3"
          >
            <h2
              id="history-title"
              className="flex items-center gap-0.5 text-lg font-semibold"
            >
              Historial
              <span className="numeric ml-1.5 text-sm font-normal text-muted-foreground">
                {listing.revisions.length}
              </span>
              <InfoTip title="Qué es una revisión">
                <p>
                  Una revisión por cada vez que el aviso cambió algo. Verlo
                  igual no suma una fila: sólo mueve «última vez».
                </p>
                <p>
                  Regla{" "}
                  <code className="font-mono">{LISTING_VIEW_VERSION}</code>.
                </p>
              </InfoTip>
            </h2>
            <Table containerLabel="Historial del aviso, tabla desplazable">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Visto</TableHead>
                  <TableHead scope="col">Desde</TableHead>
                  <TableHead scope="col" className="text-right">
                    Precio
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Variación
                  </TableHead>
                  <TableHead scope="col">Cambió</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((entry) => (
                  <TableRow key={entry.revision}>
                    <TableCell className="numeric whitespace-nowrap">
                      <time dateTime={entry.observedAt}>
                        {formatDateTime(entry.observedAt)}
                      </time>
                    </TableCell>
                    <TableCell>{PAGE_KIND_LABELS[entry.pageKind]}</TableCell>
                    <TableCell className="numeric text-right whitespace-nowrap">
                      {formatListingPrice(
                        entry.priceAmount,
                        entry.priceCurrency,
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <HistoryChange entry={entry} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {entry.changes.length === 0
                        ? "Primer avistaje"
                        : entry.changes
                            .map((change) =>
                              change === "status"
                                ? STATUS_CHANGE_LABELS[entry.status]
                                : CHANGE_LABELS[change],
                            )
                            .join(", ")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        </SheetFold>
      </div>

      <p className="text-xs text-muted-foreground">
        Fuente: {portal}, capturado al ver la página · leído del{" "}
        {PARSE_BASIS_LABELS[latest.parseBasis]} · {facts.photoCount} fotos
        publicadas · visto{" "}
        <time dateTime={listing.firstSeenAt}>
          {formatDateTime(listing.firstSeenAt)}
        </time>
        –
        <time dateTime={listing.lastSeenAt}>
          {formatDateTime(listing.lastSeenAt)}
        </time>
      </p>
    </PageContainer>
  );
}

/** La fecha de hoy en Buenos Aires: el tope de una oferta anotada. */
function todayInBuenosAires(at: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));
}

const usd = (value: number) =>
  `USD ${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(value)}`;

function unitReadingOf(
  valuation: ListingValuationReading,
  listingKey: string,
  propertyType: ListingFacts["propertyType"],
) {
  const unit = valuation.units.get(listingKey);
  const segment = segmentOf(valuation, propertyType, unit);
  return unit !== undefined && segment?.status === "published"
    ? (segment.units.get(unit.key) ?? null)
    : null;
}

/** Lo que publica, en una tira de íconos; lo que falta no se muestra. */
function Facts({
  facts,
  estimatedAreaM2,
}: {
  readonly facts: ListingFacts;
  /** Los cubiertos estimados por el lote, si el aviso no los publica. */
  readonly estimatedAreaM2: number | null;
}) {
  const land = formatArea(facts.landAreaM2 ?? facts.totalAreaM2);
  const items: readonly {
    readonly icon: LucideIcon;
    readonly label: string;
    readonly value: string | null;
  }[] = [
    estimatedAreaM2 === null
      ? {
          icon: Ruler,
          label: "Cubierta",
          value: formatArea(facts.coveredAreaM2),
        }
      : {
          icon: Ruler,
          label: "Cubierta estimada",
          value: `≈ ${formatArea(String(estimatedAreaM2))}`,
        },
    {
      icon: LandPlot,
      label: facts.landAreaM2 === null ? "Total" : "Terreno",
      value: land,
    },
    {
      icon: BedDouble,
      label: "Dormitorios",
      value: facts.bedrooms === null ? null : String(facts.bedrooms),
    },
    {
      icon: Bath,
      label: "Baños",
      value: facts.bathrooms === null ? null : String(facts.bathrooms),
    },
    {
      icon: Car,
      label: "Cocheras",
      value: facts.parkingSpaces ? String(facts.parkingSpaces) : null,
    },
    {
      icon: CalendarDays,
      label: "Antigüedad",
      value: facts.ageYears === null ? null : `${facts.ageYears} años`,
    },
    {
      icon: Receipt,
      label: "Expensas",
      value:
        facts.expensesAmount === null
          ? null
          : formatListingPrice(facts.expensesAmount, facts.expensesCurrency),
    },
  ];
  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {items.map(({ icon: Icon, label, value }) =>
          value === null ? null : (
            <div key={label} className="flex items-center gap-1.5">
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </dt>
              <dd className="numeric font-medium">{value}</dd>
            </div>
          ),
        )}
      </dl>
      {facts.condition === "unknown" &&
      facts.legalFlags.length === 0 &&
      facts.amenities.length === 0 ? null : (
        <div className="flex flex-wrap gap-1.5">
          {facts.condition === "unknown" ? null : (
            <Badge variant="outline">{CONDITION_LABELS[facts.condition]}</Badge>
          )}
          {facts.legalFlags.map((flag) => (
            <Badge key={flag} variant="secondary">
              {LEGAL_FLAG_LABELS[flag]}
            </Badge>
          ))}
          {facts.amenities.map((amenity) => (
            <Badge key={amenity} variant="outline">
              {AMENITY_LABELS[amenity]}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

/** Un capítulo plegado de la ficha: ícono, nombre y la cifra que lo resume. */
function SheetFold({
  icon: Icon,
  title,
  figure,
  children,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly figure: string | null;
  readonly children: ReactNode;
}) {
  return (
    <details className="group/sheet">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3.5 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <Icon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="shrink-0 font-medium">{title}</span>
        {figure === null ? null : (
          <span className="numeric ml-auto min-w-0 truncate text-sm text-muted-foreground">
            {figure}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform group-open/sheet:rotate-180 motion-reduce:transition-none",
            figure === null && "ml-auto",
          )}
        />
      </summary>
      <div className="flex flex-col gap-6 px-3 pt-1 pb-5 sm:px-4">
        {children}
      </div>
    </details>
  );
}

const GAP_COPY: Record<NonNullable<PriceHistoryEntry["changeGap"]>, string> = {
  first: "—",
  on_request: "consultar",
  currency_changed: "otra moneda",
};

function HistoryChange({ entry }: { readonly entry: PriceHistoryEntry }) {
  if (entry.change === null) {
    return (
      <span className="text-xs text-muted-foreground">
        {entry.changeGap === null ? "—" : GAP_COPY[entry.changeGap]}
      </span>
    );
  }
  if (entry.change === "0") {
    return <span className="text-xs text-muted-foreground">sin cambio</span>;
  }
  const text = formatPercent(entry.change, { scale: 1 });
  return (
    <ChangeIndicator
      amount={entry.change}
      text={entry.change.startsWith("-") ? text : `+${text}`}
      polarity="neutral"
    />
  );
}
