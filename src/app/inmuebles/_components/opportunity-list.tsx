import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import type { Route } from "next";
import Link from "next/link";

import type { ExclusionProposal } from "@/modules/real-estate/domain/listing-exclusion";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import type {
  BandZone,
  BarrioComparison,
  OpportunityAlert,
  RankedOpportunity,
  SinceVisitMark,
  UnrankedOpportunity,
  UnrankedReason,
} from "@/modules/real-estate/domain/opportunity-ranking";
import { cn } from "@/lib/utils";

import { BestUseVerdict } from "./best-use-verdict";
import { SaleObjectMark } from "./sale-object-mark";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${integer.format(value)}`;
const percent = (fraction: number) =>
  `${integer.format(Math.round(fraction * 100))} %`;
const signedPercent = (fraction: number) => {
  const points = Math.round(fraction * 100);
  return `${points > 0 ? "+" : points < 0 ? "−" : ""}${integer.format(Math.abs(points))} %`;
};

export const ZONE_LABELS: Readonly<Record<BandZone, string>> = {
  below_p25: "Debajo del p25",
  p25_p50: "p25–p50",
  p50_p75: "p50–p75",
  above_p75: "Arriba del p75",
};

export const UNRANKED_LABELS: Readonly<Record<UnrankedReason, string>> = {
  comparable_band_unavailable: "Su tipo no tiene banda",
  no_price: "Sin precio publicado",
  no_area: "Sin superficie publicada",
  fx_unavailable: "Sin tipo de cambio del día",
  not_for_sale: "No es una venta",
  not_active: "Dado de baja",
};

const SINCE_VISIT_LABELS: Readonly<Record<SinceVisitMark, string>> = {
  new: "Nuevo desde tu visita",
  price_cut: "Bajó desde tu visita",
};

function alertLabel(alert: OpportunityAlert): string {
  switch (alert.kind) {
    case "price_cut":
      return alert.cumulative !== null && Number(alert.cumulative) > 0
        ? `${alert.count === 1 ? "1 baja" : `${alert.count} bajas`} · −${percent(Number(alert.cumulative))}`
        : alert.count === 1
          ? "1 baja"
          : `${alert.count} bajas`;
    case "stale":
      return `Estancado · ${integer.format(alert.daysListed)} d (p75 ${integer.format(alert.p75Days)})`;
    case "new_below_p25":
      return "Nuevo bajo p25";
    case "relist":
      return alert.count === 1 ? "Republicado" : `Republicado ×${alert.count}`;
  }
}

function daysText(item: {
  readonly daysListed: number;
  readonly daysListedAtMost: number | null;
}): string {
  const single = item.daysListedAtMost === item.daysListed;
  return `${daysListedLabel(item)} ${single && item.daysListed === 1 ? "día" : "días"}`;
}

function cutsText(item: {
  readonly priceCutCount: number;
  readonly priceCutTotal: string | null;
}): string {
  if (item.priceCutCount === 0) return "sin bajas";
  const total =
    item.priceCutTotal !== null && Number(item.priceCutTotal) > 0
      ? ` · −${percent(Number(item.priceCutTotal))}`
      : "";
  return `${item.priceCutCount === 1 ? "1 baja" : `${item.priceCutCount} bajas`}${total}`;
}

function barrioText(comparison: BarrioComparison): string {
  switch (comparison.status) {
    case "compared":
      return `${signedPercent(comparison.gap)} vs. mediana ${comparison.scope === "zone" ? "de la zona" : "del barrio"} (${integer.format(comparison.medianUsdPerM2)}, n ${comparison.n})`;
    case "barrio_too_small":
      return `sin mediana de barrio ni zona (n ${comparison.n})`;
    case "no_barrio":
      return "sin barrio";
  }
}

/** La posición en la franja, 0–100, con aire a los dos lados. */
function scaleOf(values: readonly number[]) {
  const low = Math.min(...values) * 0.9;
  const high = Math.max(...values) * 1.1;
  return (value: number) => ((value - low) / (high - low)) * 100;
}

/**
 * La banda de la fila: p25–p75, la referencia y lo que pide. Repite las
 * cifras escritas al lado, así que es `aria-hidden`.
 */
function BandStrip({ item }: { readonly item: RankedOpportunity }) {
  const { band } = item;
  const at = scaleOf([band.p25, band.p75, item.priceUsd]);
  return (
    <div aria-hidden="true" className="relative h-5 w-full">
      <div className="absolute top-2 right-0 left-0 h-1.5 rounded-full bg-muted" />
      <div
        className="absolute top-2 h-1.5 rounded-full bg-chart-1/35"
        style={{
          left: `${at(band.p25)}%`,
          width: `${at(band.p75) - at(band.p25)}%`,
        }}
      />
      <div
        className="absolute top-[0.6875rem] h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-1"
        style={{ left: `${at(band.p50)}%` }}
      />
      <span
        className="absolute top-[0.6875rem] size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground"
        style={{ left: `${at(item.priceUsd)}%` }}
      />
    </div>
  );
}

export function BandLegend() {
  return (
    <p
      aria-hidden="true"
      className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"
    >
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground" />
        lo que pide
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-0.5 rounded-full bg-chart-1" />
        referencia (p50)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-5 rounded-full bg-chart-1/35" />
        banda p25–p75
      </span>
    </p>
  );
}

function Marks({
  item,
  proposal,
}: {
  readonly item: RankedOpportunity | UnrankedOpportunity;
  readonly proposal: ExclusionProposal | null;
}) {
  const farBelow = item.status === "ranked" && item.farBelowBand;
  if (
    item.alerts.length === 0 &&
    item.sinceVisit.length === 0 &&
    !farBelow &&
    proposal === null
  )
    return null;
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Marcas">
      {proposal === null ? null : (
        <li>
          <SaleObjectMark proposal={proposal} listing={item.key} />
        </li>
      )}
      {farBelow ? (
        <li>
          <Badge
            variant="outline"
            className="border-warning-border bg-warning-surface text-warning"
          >
            Menos de la mitad del p25
          </Badge>
        </li>
      ) : null}
      {item.sinceVisit.map((mark) => (
        <li key={mark}>
          <Badge
            variant="outline"
            className="border-info-border bg-info-surface text-info"
          >
            {SINCE_VISIT_LABELS[mark]}
          </Badge>
        </li>
      ))}
      {item.alerts.map((alert) => (
        <li key={alert.kind}>
          <Badge variant="outline" className="numeric">
            {alertLabel(alert)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function OpportunityList({
  items,
  addressOf,
  barrioNameOf,
  proposalOf,
}: {
  readonly items: readonly RankedOpportunity[];
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
  /** Lo que la regla cree que no es una venta (`F13-26`). */
  readonly proposalOf: (key: string) => ExclusionProposal | null;
}) {
  return (
    <ol className="flex flex-col divide-y rounded-xl bg-card ring-1 ring-foreground/10">
      {items.map((item) => {
        const address = addressOf(item.key) ?? "Sin dirección publicada";
        const barrio = barrioNameOf(item.barrio);
        return (
          <li
            key={item.unitKey}
            className="grid gap-x-6 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] md:items-center xl:grid-cols-[minmax(0,1fr)_17rem_17rem]"
          >
            <div className="flex min-w-0 flex-col gap-1 md:col-span-2 xl:col-span-1">
              <Link
                href={`/inmuebles/${item.key}` as Route}
                className="truncate font-medium underline-offset-4 hover:underline"
              >
                {address}
              </Link>
              <span className="numeric truncate text-xs text-muted-foreground">
                {PROPERTY_TYPE_LABELS[item.propertyType]}
                {barrio === null ? "" : ` · ${barrio}`} ·{" "}
                {integer.format(item.areaM2)} m²
              </span>
              {item.bestUse === null ? null : (
                <BestUseVerdict use={item.bestUse} className="mt-0.5" />
              )}
              <Marks item={item} proposal={proposalOf(item.key)} />
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <span className="flex items-baseline justify-between gap-2 text-xs">
                <span
                  className={cn(
                    "font-medium",
                    item.zone === "below_p25"
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {ZONE_LABELS[item.zone]}
                </span>
                <span className="numeric text-muted-foreground">
                  Percentil{" "}
                  <span className="font-medium text-foreground">
                    {item.percentile}
                  </span>
                </span>
              </span>
              <BandStrip item={item} />
              <span className="numeric text-xs text-muted-foreground">
                Banda {integer.format(item.band.p25)}–
                {integer.format(item.band.p75)} · p50{" "}
                {integer.format(item.band.p50)}
              </span>
            </div>

            <div className="flex min-w-0 flex-col gap-0.5 md:items-end md:text-right">
              <span className="numeric text-base font-semibold">
                {money(item.priceUsd)}
              </span>
              <span className="numeric text-xs text-muted-foreground">
                {integer.format(item.usdPerM2)} USD/m² ·{" "}
                {barrioText(item.barrioComparison)}
              </span>
              <span className="numeric text-xs text-muted-foreground">
                {daysText(item)} · {cutsText(item)}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function UnrankedTable({
  items,
  addressOf,
  barrioNameOf,
}: {
  readonly items: readonly UnrankedOpportunity[];
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
}) {
  return (
    <Table containerLabel="Avisos sin orden, tabla desplazable">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Aviso</TableHead>
          <TableHead scope="col">Por qué</TableHead>
          <TableHead scope="col" className="text-right">
            Precio
          </TableHead>
          <TableHead scope="col" className="text-right">
            Días
          </TableHead>
          <TableHead scope="col" className="text-right">
            Bajas
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const barrio = barrioNameOf(item.barrio);
          return (
            <TableRow key={item.unitKey}>
              <TableCell className="max-w-72">
                <Link
                  href={`/inmuebles/${item.key}` as Route}
                  className="block truncate font-medium underline-offset-4 hover:underline"
                >
                  {addressOf(item.key) ?? "Sin dirección publicada"}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {PROPERTY_TYPE_LABELS[item.propertyType]}
                  {barrio === null ? "" : ` · ${barrio}`}
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {UNRANKED_LABELS[item.reason]}
                {item.missingUnits !== null && item.missingUnits > 0 ? (
                  <span className="numeric text-muted-foreground">
                    {" "}
                    · faltan {item.missingUnits}
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {item.priceUsd === null ? "—" : money(item.priceUsd)}
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {daysText(item)}
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {item.priceCutCount}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
