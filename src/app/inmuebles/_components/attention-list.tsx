import { CalendarCheck, Eye } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import type { FocusCode } from "@/modules/real-estate/domain/opportunity-query";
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
 * «Novedades» de «Hoy» (`F15-25`): lo que pasa o se negocia **y** cambió en la
 * semana, lo último primero, con el motivo escrito. Es el mismo filtro y la
 * misma cuenta que «Novedades» en Oportunidades, que es donde se ven todas; lo
 * que ya sigue el owner está arriba y no se repite.
 */
export function AttentionList({
  items,
  total,
  cuts,
  sinceVisit,
  addressOf,
  barrioNameOf,
  portalsOf,
}: {
  readonly items: readonly IndexedRanked[];
  readonly total: number;
  /** Todo lo que bajó en la semana, pase o no. */
  readonly cuts: number;
  /** Lo que cambió desde la visita anterior; cero no se dice. */
  readonly sinceVisit: number;
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
  readonly portalsOf: (key: string) => readonly RealEstatePortal[];
}) {
  const links: readonly { focus: FocusCode; label: string }[] = [
    ...(sinceVisit > 0
      ? [
          {
            focus: "since_visit" as const,
            label: `${integer.format(sinceVisit)} desde tu visita`,
          },
        ]
      : []),
    ...(cuts > 0
      ? [
          {
            focus: "price_cut" as const,
            label: cuts === 1 ? "1 baja" : `${integer.format(cuts)} bajas`,
          },
        ]
      : []),
    ...(total > 0 ? [{ focus: "attention" as const, label: "Ver todas" }] : []),
  ];
  return (
    <section aria-labelledby="novedades-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="novedades-title" className="text-base font-semibold">
          Novedades{" "}
          <span className="numeric text-sm font-normal text-muted-foreground">
            {integer.format(total)} en {OPPORTUNITY_PARAMETERS.recentDays} días
          </span>
        </h2>
        <ul className="numeric flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
          {links.map(({ focus, label }) => (
            <li key={focus}>
              <Link
                href={`/inmuebles?foco=${focus}` as Route}
                className="text-primary underline-offset-4 hover:underline"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {total === 0
            ? "Nada que pase o se negocie cambió en la semana."
            : "Todas son casas que ya seguís."}
        </p>
      ) : null}
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item, index) => (
          <li
            key={item.unitKey}
            className={cn(
              "relative flex min-w-0 flex-col gap-1.5 rounded-lg bg-card p-3 text-sm ring-1 ring-foreground/10 focus-within:ring-ring hover:ring-foreground/30",
              // En el teléfono, las cuatro primeras: las tesis no quedan lejos.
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
