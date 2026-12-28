import { ExternalLink } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { portalOfKey } from "@/modules/real-estate/domain/listing-portals";
import {
  PORTAL_LABELS,
  PROPERTY_TYPE_LABELS,
} from "@/modules/real-estate/domain/listing-view";
import type { PendingDetail } from "@/modules/real-estate/domain/pending-details";
import type { IndexedUnranked } from "@/modules/real-estate/domain/opportunity-ranking";

import { PortalIcon } from "./portal-marks";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export type PendingItem = IndexedUnranked & {
  readonly pendingDetail: PendingDetail;
};

/** «32 % menos que 8 parecidas»: contra lo que piden, no contra un valor. */
function gapText({ gap, peers }: PendingDetail): string {
  if (gap === null) return "Sin parecidas para comparar";
  const points = Math.round(Math.abs(gap) * 100);
  return points === 0
    ? `Pide como ${integer.format(peers)} parecidas`
    : `${integer.format(points)} % ${gap < 0 ? "menos" : "más"} que ${integer.format(peers)} parecidas`;
}

/**
 * Las casas que sólo esperan su ficha (`F15-22`): sin superficie no se valúan.
 * Abrir el aviso en el perfil Inmuebles la captura y la casa entra a la lista
 * en la corrida siguiente; si no, el barrido va por este mismo orden.
 */
export function PendingDetailsList({
  items,
  addressOf,
  barrioNameOf,
  portalUrlOf,
}: {
  readonly items: readonly PendingItem[];
  readonly addressOf: (key: string) => string | null;
  readonly barrioNameOf: (key: string | null) => string | null;
  readonly portalUrlOf: (key: string) => string | null;
}) {
  return (
    <ul className="divide-y divide-border rounded-lg bg-card text-sm ring-1 ring-foreground/10">
      {items.map((item) => {
        const portal = portalOfKey(item.key);
        const url = portalUrlOf(item.key);
        const address = addressOf(item.key);
        const place = [
          PROPERTY_TYPE_LABELS[item.propertyType],
          barrioNameOf(item.barrio),
          item.traits?.bedrooms
            ? `${integer.format(item.traits.bedrooms)} dorm.`
            : null,
          item.traits?.ownerDirect ? "Dueño directo" : null,
        ]
          .filter((part) => part !== null)
          .join(" · ");
        return (
          <li
            key={item.unitKey}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_7rem_auto]"
          >
            <div className="min-w-0">
              <Link
                href={`/inmuebles/${item.key}` as Route}
                className="block truncate font-medium underline-offset-4 hover:underline"
              >
                {address ?? place}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                {address === null ? "Sin dirección" : place}
              </p>
            </div>
            <p className="numeric text-xs text-muted-foreground max-sm:col-start-1 max-sm:row-start-2">
              {gapText(item.pendingDetail)}
            </p>
            <p className="numeric text-right font-semibold whitespace-nowrap max-sm:col-start-2 max-sm:row-start-1">
              {item.priceUsd === null
                ? "Sin precio"
                : `USD ${integer.format(item.priceUsd)}`}
            </p>
            {url === null || portal === null ? null : (
              <a
                href={url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-8 items-center justify-end gap-1.5 text-xs font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline max-sm:col-start-2 max-sm:row-start-2"
              >
                <PortalIcon portal={portal} decorative />
                Abrir ficha
                <span className="sr-only"> en {PORTAL_LABELS[portal]}</span>
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
