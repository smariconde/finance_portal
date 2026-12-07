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
  OpportunityAlert,
  RankedOpportunity,
  SinceVisitMark,
  UnrankedOpportunity,
  UnrankedReason,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { SaleObjectMark } from "./sale-object-mark";
import { VerdictCard, VerdictGrid, readBestUseVerdict } from "./verdict-card";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${integer.format(value)}`;
const percent = (fraction: number) =>
  `${integer.format(Math.round(fraction * 100))} %`;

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
  new: "Nuevo",
  price_cut: "Bajó",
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

function Marks({
  item,
  proposal,
}: {
  readonly item: RankedOpportunity;
  readonly proposal: ExclusionProposal | null;
}) {
  if (
    item.alerts.length === 0 &&
    item.sinceVisit.length === 0 &&
    proposal === null
  )
    return null;
  return (
    <ul className="relative z-10 flex flex-wrap gap-1" aria-label="Marcas">
      {proposal === null ? null : (
        <li>
          <SaleObjectMark proposal={proposal} listing={item.key} />
        </li>
      )}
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
    <VerdictGrid label="Inmuebles">
      {items.map((item) => (
        <VerdictCard
          key={item.unitKey}
          listing={item.key}
          address={addressOf(item.key)}
          meta={[
            PROPERTY_TYPE_LABELS[item.propertyType],
            barrioNameOf(item.barrio),
            `${integer.format(item.areaM2)} m²`,
          ]}
          reading={readBestUseVerdict(item.bestUse, item.farBelowBand)}
          priceUsd={item.priceUsd}
          band={item.band}
          marks={<Marks item={item} proposal={proposalOf(item.key)} />}
        />
      ))}
    </VerdictGrid>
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
