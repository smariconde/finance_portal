import { ArrowDown, ArrowUp, CalendarCheck, KeyRound } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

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
import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import type {
  RealEstatePortal,
  SellerTag,
} from "@/modules/real-estate/domain/listing-capture";
import type { ExclusionProposal } from "@/modules/real-estate/domain/listing-exclusion";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  effectiveSort,
  opportunityHref,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  SORT_FIRST_DIRECTION,
  bandGap,
  rentYieldOfItem,
  type OpportunityAlert,
  type OpportunitySortKey,
  type RankedOpportunity,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { AppearedBadge } from "./attention-list";
import { ListingPhoto } from "./listing-photo";
import { PortalMarks } from "./portal-marks";
import { DEAL_KIND_LABELS } from "./portfolio-labels";
import { PriceCutBadge, cutDay, cutPercent } from "./price-cut-badge";
import { SaleObjectMark } from "./sale-object-mark";
import { SellerTagBadges } from "./seller-tags";
import {
  VERDICT_STYLE,
  VerdictCard,
  VerdictGrid,
  flagsOf,
  PairsMark,
  LocationTierMark,
  readBestUseVerdict,
} from "./verdict-card";
import { DEAL_KIND_ICONS, yieldText } from "./verdict-labels";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

const signedPercent = (fraction: number): string => {
  const points = Math.round(fraction * 100);
  return `${points > 0 ? "+" : points < 0 ? "−" : ""}${integer.format(Math.abs(points))} %`;
};

/** Lo que una fila o tarjeta necesita del mercado además de su lectura. */
export type ListingLookup = {
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
  readonly photoOf: (key: string) => string | null;
  /** Dónde está publicada la casa. */
  readonly portalsOf: (key: string) => readonly RealEstatePortal[];
  /** Lo que la regla cree que no es una venta (`F13-26`). */
  readonly proposalOf: (key: string) => ExclusionProposal | null;
  /** Lo que dice el vendedor, sin peso (`listing-features-1.1.0`). */
  readonly tagsOf: (key: string) => readonly SellerTag[];
  /** Desde cuándo pasa, según las corridas de evaluación (`F15-03`). */
  readonly passingSinceOf?: (key: string) => string | null;
  /** Cuándo la vio por primera vez el barrido, si fue en la semana. */
  readonly appearedOf?: (key: string) => string | null;
};

function metaOf(
  item: RankedOpportunity,
  { barrioNameOf }: ListingLookup,
): (string | null)[] {
  return [
    PROPERTY_TYPE_LABELS[item.propertyType],
    barrioNameOf(item.barrio),
    `${item.areaEstimate ? "≈ " : ""}${integer.format(item.areaM2)} m²`,
  ];
}

/** Con al menos una foto en la vista hay lugar para todas; si no, para ninguna. */
function showsPhotos(
  items: readonly RankedOpportunity[],
  { photoOf }: ListingLookup,
): boolean {
  return items.some((item) => photoOf(item.key) !== null);
}

function AlertBadge({ alert }: { readonly alert: OpportunityAlert }) {
  switch (alert.kind) {
    case "price_cut":
      return <PriceCutBadge fraction={alert.cut.fraction} at={alert.cut.at} />;
    case "new":
      return (
        <Badge
          variant="outline"
          className="border-info-border bg-info-surface text-info"
        >
          Nuevo
        </Badge>
      );
    case "stale":
      return (
        <Badge variant="outline" className="numeric">
          Estancado · {integer.format(alert.daysListed)} d
        </Badge>
      );
    case "relist":
      return (
        <Badge variant="outline" className="numeric">
          Republicado{alert.count === 1 ? "" : ` ×${alert.count}`}
        </Badge>
      );
  }
}

/** «Pasa desde 3/12»: la primera corrida que la dio por buena, sin cortes. */
function PassingSinceBadge({ at }: { readonly at: string }) {
  return (
    <Badge
      variant="outline"
      className="numeric border-positive-border bg-positive-surface text-positive"
    >
      <CalendarCheck aria-hidden="true" />
      Pasa desde <time dateTime={at}>{cutDay(at)}</time>
    </Badge>
  );
}

function Marks({
  item,
  proposal,
  passingSince = null,
  appearedAt = null,
  rentYield,
  tags,
}: {
  readonly item: RankedOpportunity;
  readonly proposal: ExclusionProposal | null;
  readonly passingSince?: string | null;
  readonly appearedAt?: string | null;
  /** Lo que rinde alquilada, si además pasa así; `null`, no se marca. */
  readonly rentYield: number | null;
  readonly tags: readonly SellerTag[];
}) {
  // «Nuevo» ya lo dice, y mejor: su alta está acotada.
  const appeared =
    appearedAt !== null && !item.alerts.some((alert) => alert.kind === "new")
      ? appearedAt
      : null;
  if (
    item.alerts.length === 0 &&
    appeared === null &&
    passingSince === null &&
    proposal === null &&
    rentYield === null &&
    tags.length === 0
  )
    return null;
  return (
    <ul className="relative z-10 flex flex-wrap gap-1" aria-label="Marcas">
      {passingSince === null ? null : (
        <li>
          <PassingSinceBadge at={passingSince} />
        </li>
      )}
      {appeared === null ? null : (
        <li>
          <AppearedBadge at={appeared} />
        </li>
      )}
      {proposal === null ? null : (
        <li>
          <SaleObjectMark proposal={proposal} listing={item.key} />
        </li>
      )}
      {item.alerts.map((alert) => (
        <li key={alert.kind}>
          <AlertBadge alert={alert} />
        </li>
      ))}
      {rentYield === null ? null : (
        <li>
          <Badge variant="outline" className="numeric">
            <KeyRound aria-hidden="true" />
            Renta {yieldText(rentYield)}
          </Badge>
        </li>
      )}
      <SellerTagBadges tags={tags} />
    </ul>
  );
}

export function OpportunityCards({
  items,
  lookup,
  query,
}: {
  readonly items: readonly RankedOpportunity[];
  readonly lookup: ListingLookup;
  readonly query: OpportunityQuery;
}) {
  const photos = showsPhotos(items, lookup);
  return (
    <VerdictGrid label="Inmuebles">
      {items.map((item) => (
        <VerdictCard
          key={item.unitKey}
          listing={item.key}
          address={lookup.addressOf(item.key)}
          meta={metaOf(item, lookup)}
          reading={readBestUseVerdict(item.bestUse, flagsOf(item))}
          priceUsd={item.priceUsd}
          band={item.band}
          cut={item.lastPriceCut}
          photo={photos ? lookup.photoOf(item.key) : undefined}
          portals={lookup.portalsOf(item.key)}
          tier={item.locationTier}
          marks={
            <Marks
              item={item}
              proposal={lookup.proposalOf(item.key)}
              passingSince={lookup.passingSinceOf?.(item.key) ?? null}
              appearedAt={lookup.appearedOf?.(item.key) ?? null}
              tags={lookup.tagsOf(item.key)}
              rentYield={
                query.filter.reading === "business" &&
                item.bestUse?.rent?.stress.passes
                  ? rentYieldOfItem(item)
                  : null
              }
            />
          }
        />
      ))}
    </VerdictGrid>
  );
}

type Column = {
  readonly key: OpportunitySortKey;
  readonly label: string;
  /** Lo que dice la columna, cuando su nombre corto no alcanza. */
  readonly title?: string;
};

const MARGIN_COLUMN: Column = {
  key: "margen",
  label: "Hasta %",
  title:
    "Cuánto más de lo que pide podés pagar; en negativo, lo que hay que bajar",
};

const RENT_COLUMN: Column = {
  key: "renta",
  label: "Renta",
  title: "Lo que rinde alquilada por año, neto",
};

const COLUMNS: readonly Column[] = [
  { key: "precio", label: "Pide" },
  { key: "cierra", label: "Cierra hasta" },
  { key: "m2", label: "USD/m²" },
  {
    key: "parecidos",
    label: "Parecidos",
    title: "Lo que pide contra el p50 de los avisos parecidos",
  },
  { key: "baja", label: "Bajó" },
  { key: "fecha", label: "Cuándo", title: "Cuándo se vio la última baja" },
  { key: "dias", label: "Días", title: "Días publicado" },
  {
    key: "ubicacion",
    label: "Ubicación",
    title: "Tercil del valor de la tierra de IDECOR",
  },
];

/** La misma lista para comparar: cada columna se ordena desde su nombre. */
export function OpportunityTable({
  items,
  lookup,
  query,
}: {
  readonly items: readonly RankedOpportunity[];
  readonly lookup: ListingLookup;
  readonly query: OpportunityQuery;
}) {
  const photos = showsPhotos(items, lookup);
  const rent = query.filter.reading === "rent";
  // Primero la cifra que manda.
  const columns = [rent ? RENT_COLUMN : MARGIN_COLUMN, ...COLUMNS];
  return (
    <Table
      containerLabel="Inmuebles, tabla desplazable"
      className="numeric [&_td]:py-2"
    >
      <caption className="sr-only">
        Inmuebles en dólares. Los nombres de las columnas ordenan la tabla.
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Inmueble</TableHead>
          <TableHead scope="col">{rent ? "Alquilada" : "Negocio"}</TableHead>
          {columns.map((column) => (
            <SortHead key={column.key} column={column} query={query} />
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <OpportunityRow
            key={item.unitKey}
            item={item}
            lookup={lookup}
            photos={photos}
            rent={rent}
          />
        ))}
      </TableBody>
    </Table>
  );
}

function SortHead({
  column: { key, label, title },
  query,
}: {
  readonly column: Column;
  readonly query: OpportunityQuery;
}) {
  const sort = effectiveSort(query);
  const active = sort.key === key;
  const next = active
    ? sort.direction === "asc"
      ? "desc"
      : "asc"
    : SORT_FIRST_DIRECTION[key];
  const Arrow =
    (active ? sort.direction : next) === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      scope="col"
      aria-sort={
        !active
          ? undefined
          : sort.direction === "asc"
            ? "ascending"
            : "descending"
      }
      className="text-right"
    >
      <Link
        href={
          opportunityHref(query, {
            sort: { key, direction: next },
          }) as Route
        }
        scroll={false}
        title={title}
        className={cn(
          "group/sort inline-flex items-center gap-1 rounded-sm py-1 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <Arrow
          aria-hidden="true"
          className={cn(
            "size-3.5",
            !active &&
              "opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60",
          )}
        />
        {label}
      </Link>
    </TableHead>
  );
}

function OpportunityRow({
  item,
  lookup,
  photos,
  rent,
}: {
  readonly item: RankedOpportunity;
  readonly lookup: ListingLookup;
  readonly photos: boolean;
  /** Se lee alquilada: sin negocio. */
  readonly rent: boolean;
}) {
  const reading = readBestUseVerdict(item.bestUse, flagsOf(item));
  const { icon: VerdictIcon, label, text } = VERDICT_STYLE[reading.verdict];
  const best = item.bestUse?.best ?? null;
  const KindIcon = reading.kind === null ? null : DEAL_KIND_ICONS[reading.kind];
  const proposal = lookup.proposalOf(item.key);
  const rentYield = rentYieldOfItem(item);
  return (
    <TableRow>
      <TableCell className="sm:min-w-56">
        <div className="flex items-center gap-3">
          {photos ? (
            <ListingPhoto
              url={lookup.photoOf(item.key)}
              className="h-10 w-16 rounded-md max-sm:hidden"
            />
          ) : null}
          <div className="max-w-40 min-w-0 sm:max-w-60">
            <Link
              href={`/inmuebles/${item.key}` as Route}
              className="block truncate font-medium underline-offset-4 hover:underline"
            >
              {lookup.addressOf(item.key) ?? "Sin dirección publicada"}
            </Link>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <PortalMarks portals={lookup.portalsOf(item.key)} />
              <span className="truncate">
                {metaOf(item, lookup)
                  .filter((part) => part !== null)
                  .join(" · ")}
              </span>
            </span>
            {proposal === null ? null : (
              <SaleObjectMark proposal={proposal} listing={item.key} />
            )}
          </div>
        </div>
      </TableCell>
      <TableCell>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <VerdictIcon
            {...(rent
              ? { "aria-hidden": true }
              : { role: "img", "aria-label": label })}
            className={cn(
              "size-4 shrink-0",
              reading.verdict === "passes" || reading.verdict === "almost"
                ? text
                : "text-muted-foreground",
            )}
          />
          {rent ? (
            label
          ) : KindIcon === null || reading.kind === null ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <>
              <KindIcon
                aria-hidden="true"
                className="size-3.5 text-muted-foreground"
              />
              {DEAL_KIND_LABELS[reading.kind]}
              {reading.pairsGap === null ? null : (
                <PairsMark gap={reading.pairsGap} compact />
              )}
            </>
          )}
        </span>
      </TableCell>
      <Figure className={cn("font-semibold", text)}>
        {rent
          ? rentYield === null
            ? null
            : yieldText(rentYield)
          : best === null
            ? null
            : best.margin <= -1
              ? "No cierra"
              : signedPercent(best.margin)}
      </Figure>
      <Figure>{integer.format(item.priceUsd)}</Figure>
      <Figure>
        {best === null || best.stress.strict.maxPurchaseUsd <= 0
          ? null
          : integer.format(best.stress.strict.maxPurchaseUsd)}
      </Figure>
      <Figure>
        {item.areaEstimate ? "≈ " : ""}
        {integer.format(item.usdPerM2)}
      </Figure>
      <Figure>{signedPercent(bandGap(item))}</Figure>
      <Figure className="font-medium text-info">
        {item.lastPriceCut === null
          ? null
          : `−${cutPercent(item.lastPriceCut.fraction)}`}
      </Figure>
      <Figure>
        {item.lastPriceCut === null ? null : (
          <time dateTime={item.lastPriceCut.at}>
            {cutDay(item.lastPriceCut.at)}
          </time>
        )}
      </Figure>
      <Figure>{daysListedLabel(item)}</Figure>
      <Figure>
        {item.locationTier === null ? null : (
          <LocationTierMark tier={item.locationTier} compact />
        )}
      </Figure>
    </TableRow>
  );
}

/** Una cifra a la derecha; lo que falta es una raya, nunca un cero. */
function Figure({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <TableCell className={cn("text-right whitespace-nowrap", className)}>
      {children ?? <span className="font-normal text-muted-foreground">—</span>}
    </TableCell>
  );
}
