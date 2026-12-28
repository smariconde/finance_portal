import { CalendarCheck, Eye } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  opportunityHref,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  OPPORTUNITY_PARAMETERS,
  opportunityVerdict,
  type IndexedRanked,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { PortalMarks } from "./portal-marks";
import { DEAL_KIND_LABELS } from "./portfolio-labels";
import { PriceCutBadge, cutDay } from "./price-cut-badge";
import { VERDICT_STYLE } from "./verdict-card";
import { bestUseLine } from "./verdict-labels";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** «Apareció · 27/12»: el barrido no la había visto; el portal no da el alta. */
export function AppearedBadge({ at }: { readonly at: string }) {
  return (
    <Badge
      variant="outline"
      className="numeric border-info-border bg-info-surface text-info"
      title="La primera vez que la vio el barrido; el portal no dice cuándo se publicó"
    >
      <Eye aria-hidden="true" />
      Apareció · <time dateTime={at}>{cutDay(at)}</time>
    </Badge>
  );
}

/**
 * «Para mirar hoy» (`F15-21`): lo que pasa o se negocia **y** cambió en la
 * semana, lo último primero, con el motivo escrito. Sale del índice de la
 * corrida, sin otra lectura.
 */
export function AttentionList({
  items,
  total,
  query,
  addressOf,
  barrioNameOf,
  portalsOf,
}: {
  readonly items: readonly IndexedRanked[];
  readonly total: number;
  readonly query: OpportunityQuery;
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
  readonly portalsOf: (key: string) => readonly RealEstatePortal[];
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="mirar-title" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="mirar-title" className="text-base font-semibold">
          Para mirar hoy{" "}
          <span className="numeric text-sm font-normal text-muted-foreground">
            {integer.format(total)} en {OPPORTUNITY_PARAMETERS.recentDays} días
          </span>
        </h2>
        {total > items.length ? (
          <Link
            href={
              opportunityHref(query, {
                focus: "attention",
                sort: null,
                showAll: false,
              }) as Route
            }
            scroll={false}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Ver todas
          </Link>
        ) : null}
      </div>
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item, index) => (
          <li
            key={item.unitKey}
            className={cn(
              "relative flex min-w-0 flex-col gap-1.5 rounded-lg bg-card p-3 text-sm ring-1 ring-foreground/10 focus-within:ring-ring hover:ring-foreground/30",
              // En el teléfono, las cuatro primeras: la lista no queda lejos.
              index >= 4 && "max-md:hidden",
            )}
          >
            <AttentionItem
              item={item}
              address={addressOf(item.key)}
              barrio={barrioNameOf(item.barrio)}
              portals={portalsOf(item.key)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function AttentionItem({
  item,
  address,
  barrio,
  portals,
}: {
  readonly item: IndexedRanked;
  readonly address: string | null;
  readonly barrio: string | null;
  readonly portals: readonly RealEstatePortal[];
}) {
  const { icon: Icon, label, text } = VERDICT_STYLE[opportunityVerdict(item)];
  const line = bestUseLine(item.bestUse);
  const place = [PROPERTY_TYPE_LABELS[item.propertyType], barrio]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <>
      <ul aria-label="Qué cambió" className="flex flex-wrap gap-1">
        {(item.recent ?? []).map((mark) => (
          <li key={mark.kind}>
            {mark.kind === "passing" ? (
              <Badge
                variant="outline"
                className="numeric border-positive-border bg-positive-surface text-positive"
              >
                <CalendarCheck aria-hidden="true" />
                Empezó a pasar ·{" "}
                <time dateTime={mark.at}>{cutDay(mark.at)}</time>
              </Badge>
            ) : mark.kind === "appeared" ? (
              <AppearedBadge at={mark.at} />
            ) : item.lastPriceCut === null ? null : (
              <PriceCutBadge
                fraction={item.lastPriceCut.fraction}
                at={mark.at}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3">
        <Link
          href={`/inmuebles/${item.key}` as Route}
          className="min-w-0 truncate font-medium outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {address ?? place}
        </Link>
        <span className="numeric shrink-0 font-semibold">
          USD {integer.format(item.priceUsd)}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <PortalMarks portals={portals} />
        <span className="min-w-0 truncate">
          {address === null ? "Sin dirección" : place}
        </span>
        <span
          className={cn(
            "numeric ml-auto inline-flex shrink-0 items-center gap-1 font-medium",
            text,
          )}
        >
          <Icon role="img" aria-label={label} className="size-3.5" />
          {[
            line.kind === null ? null : DEAL_KIND_LABELS[line.kind],
            line.headline,
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        </span>
      </div>
    </>
  );
}
