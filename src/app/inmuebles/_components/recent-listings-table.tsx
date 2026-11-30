import type { Route } from "next";
import Link from "next/link";

import { formatDateTime } from "@/app/_components/trading-format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ListingMarketReading } from "@/modules/real-estate/application/listing-market";
import type { ListingValuationReading } from "@/modules/real-estate/application/listing-valuation";
import {
  CONDITION_LABELS,
  OPERATION_LABELS,
  PORTAL_LABELS,
  PROPERTY_TYPE_LABELS,
  listingSlug,
} from "@/modules/real-estate/domain/listing-view";

import { formatArea, formatListingPrice } from "./listing-format";

const RECENT_LIMIT = 100;

/**
 * Los avisos vistos más recientemente (`F13-02`): lo que la extensión trajo,
 * sin orden de oportunidad. Queda plegado debajo de las oportunidades.
 */
export function RecentListingsTable({
  market,
  valuation,
}: {
  readonly market: ListingMarketReading;
  readonly valuation: ListingValuationReading;
}) {
  const listings = [...market.listings.values()]
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, RECENT_LIMIT);
  const percentileOf = (key: string): number | null => {
    const unit = valuation.units.get(key);
    if (unit === undefined) return null;
    const segment = valuation.segments.get(unit.propertyType);
    return segment?.status === "published"
      ? (segment.units.get(unit.key)?.percentile ?? null)
      : null;
  };
  const historyOf = (key: string) => {
    const unit = market.units.unitOf.get(key);
    return unit === undefined ? undefined : market.histories.get(unit);
  };
  return (
    <Table containerLabel="Avisos vistos últimamente, tabla desplazable">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Aviso</TableHead>
          <TableHead scope="col" className="text-right">
            Precio
          </TableHead>
          <TableHead scope="col" className="text-right">
            Cubierta
          </TableHead>
          <TableHead scope="col" className="text-right">
            Terreno
          </TableHead>
          <TableHead scope="col" className="text-right">
            Amb.
          </TableHead>
          <TableHead scope="col">Estado</TableHead>
          <TableHead scope="col" className="text-right">
            <abbr title="Días publicado, al menos" className="no-underline">
              Días
            </abbr>
          </TableHead>
          <TableHead scope="col" className="text-right">
            Bajas
          </TableHead>
          <TableHead scope="col" className="text-right">
            <abbr
              title="Percentil del precio en su valor de referencia: bajo es que la mayoría de los parecidos pide más"
              className="no-underline"
            >
              Pctl.
            </abbr>
          </TableHead>
          <TableHead scope="col">Visto</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {listings.map((listing) => {
          const facts = listing.revisions.at(-1)!.facts;
          const key = listingSlug(listing.source, listing.externalId);
          const history = historyOf(key);
          return (
            <TableRow key={key}>
              <TableCell className="max-w-72">
                <Link
                  href={`/inmuebles/${key}` as Route}
                  className="block truncate font-medium underline-offset-4 hover:underline"
                >
                  {facts.addressDeclared ?? "Sin dirección publicada"}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {PROPERTY_TYPE_LABELS[facts.propertyType]} ·{" "}
                  {OPERATION_LABELS[facts.operation]} ·{" "}
                  {PORTAL_LABELS[listing.source]}
                </span>
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {formatListingPrice(facts.priceAmount, facts.priceCurrency)}
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {formatArea(facts.coveredAreaM2) ?? "—"}
              </TableCell>
              <TableCell className="numeric text-right whitespace-nowrap">
                {formatArea(facts.landAreaM2) ?? "—"}
              </TableCell>
              <TableCell className="numeric text-right">
                {facts.rooms ?? "—"}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {CONDITION_LABELS[facts.condition]}
              </TableCell>
              <TableCell className="numeric text-right">
                {history === undefined
                  ? "—"
                  : history.seenSinceCoverageStart
                    ? `≥ ${history.daysListed}`
                    : history.daysListed}
              </TableCell>
              <TableCell
                className={
                  history !== undefined && history.priceCutCount > 0
                    ? "numeric text-right font-semibold"
                    : "numeric text-right text-muted-foreground"
                }
              >
                {history?.priceCutCount ?? "—"}
              </TableCell>
              <TableCell className="numeric text-right">
                {percentileOf(key) ?? "—"}
              </TableCell>
              <TableCell className="numeric whitespace-nowrap text-muted-foreground">
                <time dateTime={listing.lastSeenAt}>
                  {formatDateTime(listing.lastSeenAt)}
                </time>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
