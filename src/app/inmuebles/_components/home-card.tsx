import { CircleCheck, Eye } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import type {
  HomeCost,
  HomeCostGap,
  HomeRow,
} from "@/modules/real-estate/domain/home-search";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";

import { SCOPE_LABELS } from "./portfolio-labels";
import { PortalMarks } from "./portal-marks";
import { PriceCutBadge } from "./price-cut-badge";
import {
  CardPhoto,
  priceBeforeCut,
  REVIEW_REASON_LABELS,
} from "./verdict-card";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${integer.format(value)}`;
const day = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

const GAP_LABELS: Readonly<Record<HomeCostGap, string>> = {
  no_price: "Sin precio publicado",
  no_covered_area: "Sin superficie cubierta",
  fx_unavailable: "Sin tipo de cambio",
};

type Computed = Extract<HomeCost, { status: "computed" }>;

/**
 * Lo que sale cada alcance, desde cero: gris la compra, fuerte la obra. La raya
 * es comprar una parecida ya terminada. Las cifras van escritas, así que las
 * barras son `aria-hidden`.
 */
function CostBars({ cost }: { readonly cost: Computed }) {
  const top =
    Math.max(
      ...cost.scopes.map((item) => item.totalUsd),
      cost.finishedUsd ?? 0,
    ) * 1.04;
  const at = (value: number) => `${(value / top) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      <dl className="flex flex-col gap-1.5">
        {cost.scopes.map((item) => {
          const suggested = item.scope === cost.suggested;
          return (
            <div
              key={item.scope}
              className={cn(
                "grid grid-cols-[6.5rem_minmax(0,1fr)_5rem] items-center gap-2 text-sm",
                suggested ? "font-semibold" : "text-muted-foreground",
              )}
            >
              <dt className="truncate">
                {SCOPE_LABELS[item.scope]}
                {suggested ? (
                  <span className="sr-only"> (sugerida)</span>
                ) : null}
              </dt>
              <dd className="contents">
                <span aria-hidden="true" className="relative h-3">
                  <span className="absolute inset-0 rounded-sm bg-muted" />
                  <span
                    className="absolute inset-y-0 left-0 rounded-l-sm bg-muted-foreground/45"
                    style={{ width: at(cost.purchaseUsd) }}
                  />
                  <span
                    className={cn(
                      "absolute inset-y-0 rounded-r-sm bg-chart-1",
                      !suggested && "opacity-45",
                    )}
                    style={{
                      left: at(cost.purchaseUsd),
                      width: at(item.remodelUsd),
                    }}
                  />
                  {cost.finishedUsd === null ? null : (
                    <span
                      className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground"
                      style={{ left: at(cost.finishedUsd) }}
                    />
                  )}
                </span>
                <span className="numeric text-right">
                  {integer.format(item.totalUsd)}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <dl className="numeric flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <Key mark="size-2 rounded-xs bg-muted-foreground/45" label="Compra">
          {integer.format(cost.purchaseUsd)}
        </Key>
        {cost.finishedUsd === null ? null : (
          <Key mark="h-3 w-0.5 bg-foreground" label="Ya terminada">
            {integer.format(cost.finishedUsd)}
          </Key>
        )}
      </dl>
    </div>
  );
}

function Key({
  mark,
  label,
  children,
}: {
  readonly mark: string;
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="flex items-center gap-1.5">
        <span aria-hidden="true" className={mark} />
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

const INFO = "numeric border-info-border bg-info-surface text-info";

/** Una casa de la búsqueda (`F13-12`): qué pide, cuánto sale con obra y qué cambió. */
export function HomeCard({
  home,
  barrio,
  photo,
  portals,
  marks,
  actions,
}: {
  readonly home: HomeRow;
  readonly barrio: string;
  /** Sin la propiedad no hay lugar para la foto; `null`, el lugar vacío. */
  readonly photo?: string | null;
  readonly portals: readonly RealEstatePortal[];
  readonly marks: ReactNode;
  readonly actions: ReactNode;
}) {
  const cut = home.history.lastPriceCut;
  const was =
    home.priceUsd === null ? null : priceBeforeCut(cut, home.priceUsd);
  return (
    <li className="relative flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4 shadow-xs ring-1 ring-foreground/10 transition-shadow focus-within:ring-ring hover:ring-foreground/30 motion-reduce:transition-none">
      {photo === undefined ? null : <CardPhoto url={photo} />}
      <div className="flex min-h-5 flex-wrap items-center gap-1.5">
        {home.opportunity ? (
          <Badge
            variant="outline"
            className="border-positive-border bg-positive-surface text-positive"
          >
            <CircleCheck aria-hidden="true" />
            Oportunidad
          </Badge>
        ) : null}
        {home.review ? (
          <Badge
            variant="outline"
            className="border-warning-border bg-warning-surface text-warning"
          >
            <Eye aria-hidden="true" />
            Revisar
            {home.quality.reasons.map((reason) => (
              <span key={reason} className="font-normal">
                · {REVIEW_REASON_LABELS[reason]}
              </span>
            ))}
          </Badge>
        ) : null}
        {home.enteredAt === null ? null : (
          <Badge variant="outline" className={INFO}>
            Entró · {day.format(new Date(home.enteredAt))}
          </Badge>
        )}
        {cut === null ? null : (
          <PriceCutBadge fraction={cut.fraction} at={cut.at} />
        )}
        <span className="numeric ml-auto text-xs text-muted-foreground">
          {home.percentile === null
            ? "Sin banda"
            : `Percentil ${home.percentile}`}
        </span>
      </div>
      <div className="min-w-0">
        <p className="numeric text-xl leading-tight font-semibold tracking-tight">
          {was === null ? null : (
            <del className="mr-2 text-base font-normal text-muted-foreground">
              <span className="sr-only">antes </span>
              {integer.format(was)}
            </del>
          )}
          {home.priceUsd === null ? "Consultar" : money(home.priceUsd)}
        </p>
        <Link
          href={`/inmuebles/${home.key}` as Route}
          className="block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {home.address ?? "Sin dirección publicada"}
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <p className="numeric truncate text-xs text-muted-foreground">
            {[
              PROPERTY_TYPE_LABELS[home.propertyType],
              barrio,
              home.coveredAreaM2 === null
                ? null
                : `${home.areaEstimated ? "≈ " : ""}${integer.format(home.coveredAreaM2)} m²`,
              home.bedrooms === null ? null : `${home.bedrooms} dorm.`,
              `${daysListedLabel(home.history)} d`,
            ]
              .filter((part) => part !== null)
              .join(" · ")}
          </p>
          <PortalMarks portals={portals} className="ml-auto" />
        </div>
      </div>
      <div className="mt-auto">
        {home.cost.status === "computed" ? (
          <CostBars cost={home.cost} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {home.cost.gaps.map((gap) => GAP_LABELS[gap]).join(" · ")}
          </p>
        )}
      </div>
      <div className="relative z-10 flex flex-wrap items-center gap-1.5">
        {marks}
        {home.barrioBasis === "declared" ? (
          <Badge variant="outline">Barrio según el aviso</Badge>
        ) : null}
        {home.history.notSeenSince === null ? null : (
          <Badge variant="outline" className="numeric">
            No vista desde {day.format(new Date(home.history.notSeenSince))}
          </Badge>
        )}
      </div>
      <div className="relative z-10 border-t pt-3">{actions}</div>
    </li>
  );
}
