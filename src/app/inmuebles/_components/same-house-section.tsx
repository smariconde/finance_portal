import { daysListedLabel } from "@/modules/real-estate/domain/days-listed-label";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import type { ListingMarketReading } from "@/modules/real-estate/application/listing-market";
import {
  DEDUP_THRESHOLDS,
  LISTING_DEDUP_VERSION,
  type DedupEvidence,
} from "@/modules/real-estate/domain/listing-dedup";
import {
  LISTING_PRICE_HISTORY_VERSION,
  STALE_MIN_COVERAGE_DAYS,
  STALE_MIN_UNITS,
  type Staleness,
  type UnitHistory,
} from "@/modules/real-estate/domain/listing-price-history";
import type { LinkBasis } from "@/modules/real-estate/domain/listing-units";
import { PORTAL_LABELS } from "@/modules/real-estate/domain/listing-view";
import { formatPercent } from "@/modules/valuation/domain/display-format";

import { formatListingPrice } from "./listing-format";
import { PortalIcon } from "./portal-marks";
import { MatchDecision } from "./match-decision";

const BASIS_LABELS: Readonly<Record<LinkBasis, string>> = {
  dedup_affirmed: "Por fotos",
  owner_confirmed: "Confirmado",
};

function evidenceChips(evidence: DedupEvidence): readonly string[] {
  const chips: string[] = [];
  if (evidence.photosInCommon > 0)
    chips.push(
      `${evidence.photosInCommon} ${evidence.photosInCommon === 1 ? "foto igual" : "fotos iguales"}`,
    );
  if (evidence.descriptionMatch) chips.push("Descripción parecida");
  if (evidence.surfaceMatch) chips.push("Misma superficie");
  if (evidence.samePrice) chips.push("Mismo precio");
  if (evidence.roomsMatch) chips.push("Mismos ambientes");
  if (evidence.pinDistanceM !== null)
    chips.push(`Pines a ${evidence.pinDistanceM} m`);
  return chips;
}

function percent(value: string): string {
  return formatPercent(value, { scale: 1 });
}

/**
 * Lo que dice el mercado de esta casa (`F13-05`): cuánto lleva publicada, si
 * bajó, si la republicaron y quién más la publica. Cifras de la unidad —todos
 * los avisos de la misma casa—, no sólo de este aviso.
 */
export function MarketSignals({
  history,
  staleness,
}: {
  readonly history: UnitHistory;
  readonly staleness: Staleness;
}) {
  const cut =
    history.priceCutTotal !== null &&
    !history.priceCutTotal.startsWith("-") &&
    history.priceCutTotal !== "0"
      ? history.priceCutTotal
      : null;

  return (
    <section aria-labelledby="market-title" className="flex flex-col gap-3">
      <h2
        id="market-title"
        className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-lg font-semibold"
      >
        <span className="flex items-center gap-0.5">
          En el mercado
          <InfoTip title="Cómo se cuenta">
            <p>
              Desde el primer día que se vio cualquier aviso de esta casa. Es
              «al menos»: el portal no publica desde cuándo está.
            </p>
            <p>
              Una baja es un precio menor en el mismo aviso, o una republicación
              más barata de la misma inmobiliaria. Dos inmobiliarias con precios
              distintos no son una baja: es la dispersión.
            </p>
            <p>
              Estancado: más días que el 75 % de su tipo y sin cambio de precio.
              Pide {STALE_MIN_COVERAGE_DAYS} días de barrido y {STALE_MIN_UNITS}{" "}
              avisos activos del tipo.
            </p>
            <p>
              Regla{" "}
              <code className="font-mono">{LISTING_PRICE_HISTORY_VERSION}</code>
              .
            </p>
          </InfoTip>
        </span>
        {staleness.stale === true ? (
          <Badge
            variant="outline"
            className="border-warning-border bg-warning-surface text-warning"
          >
            Estancado
          </Badge>
        ) : null}
        {history.notSeenSince === null ? null : (
          <Badge variant="outline" className="numeric">
            No visto desde{" "}
            <time dateTime={history.notSeenSince}>
              {formatDateTime(history.notSeenSince)}
            </time>
          </Badge>
        )}
        {history.removed ? <Badge variant="outline">Dado de baja</Badge> : null}
      </h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Días publicado"
          value={daysListedLabel(history)}
          detail={
            <>
              desde{" "}
              <time dateTime={history.firstSeenAt}>
                {formatDateTime(history.firstSeenAt)}
              </time>
            </>
          }
          size="sm"
        />
        <StatTile
          label="Bajas de precio"
          value={history.priceCutCount}
          detail={
            cut === null
              ? history.initialPrice === null
                ? undefined
                : `inicial ${formatListingPrice(history.initialPrice.amount, history.initialPrice.currency)}`
              : `−${percent(cut)} desde ${formatListingPrice(history.initialPrice!.amount, history.initialPrice!.currency)}`
          }
          size="sm"
        />
        <StatTile
          label="Republicada"
          value={history.relistCount}
          detail={history.relistCount === 0 ? undefined : "misma inmobiliaria"}
          size="sm"
        />
        <StatTile
          label="Inmobiliarias"
          value={history.agencies}
          detail={
            history.duplicateSpread === null
              ? undefined
              : `${percent(history.duplicateSpread)} entre precios`
          }
          size="sm"
        />
      </div>
    </section>
  );
}

/**
 * Los otros avisos de la misma casa y los que podrían serlo (`F13-05`). Un
 * candidato no entra en ninguna cifra hasta que el owner lo confirma.
 */
export function SameHouseSection({
  listingKey,
  market,
}: {
  readonly listingKey: string;
  readonly market: ListingMarketReading;
}) {
  const unit = market.units.unitOf.get(listingKey) ?? listingKey;
  const siblings = (market.units.members.get(unit) ?? []).filter(
    (key) => key !== listingKey,
  );
  const basisOf = (key: string): LinkBasis | null => {
    const direct = market.units.links.find(
      (link) =>
        (link.a === key && link.b === listingKey) ||
        (link.b === key && link.a === listingKey),
    );
    return direct?.basis ?? null;
  };
  const candidates = market.units.pending
    .filter((pending) => pending.a === listingKey || pending.b === listingKey)
    .map((pending) => ({
      other: pending.a === listingKey ? pending.b : pending.a,
      match: pending.match,
    }));
  const dismissedInside = market.units.dismissedInside.some(
    (pair) => pair.a === listingKey || pair.b === listingKey,
  );

  return (
    <section aria-labelledby="same-house-title" className="flex flex-col gap-3">
      <h2
        id="same-house-title"
        className="flex items-center gap-0.5 text-lg font-semibold"
      >
        Misma casa
        <span className="numeric ml-1.5 text-sm font-normal text-muted-foreground">
          {siblings.length}
        </span>
        <InfoTip title="Cómo se reconoce">
          <p>
            Por las fotos: la misma foto, aunque la recompriman, deja una huella
            casi igual. Hacen falta {DEDUP_THRESHOLDS.affirmedMinPhotos} fotos
            iguales y que la superficie, los ambientes y el lugar no se
            contradigan.
          </p>
          <p>
            Con menos evidencia queda como candidato y lo decidís vos; hasta
            entonces no cuenta para ninguna cifra.
          </p>
          <p>
            Regla <code className="font-mono">{LISTING_DEDUP_VERSION}</code>.
          </p>
        </InfoTip>
      </h2>

      {dismissedInside ? (
        <p className="text-sm text-warning">
          Descartaste un aviso que otro vuelve a unir a esta casa.
        </p>
      ) : null}

      {siblings.length === 0 && candidates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ningún otro aviso parecido.
        </p>
      ) : (
        <ul
          aria-label="Avisos de la misma casa"
          className="divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10"
        >
          {siblings.map((key) => {
            const listing = market.listings.get(key)!;
            const facts = listing.revisions.at(-1)!.facts;
            const basis = basisOf(key);
            return (
              <SameHouseRow
                key={key}
                portal={listing.source}
                slug={key}
                address={facts.addressDeclared}
                detail={[PORTAL_LABELS[listing.source], facts.agency]}
                price={formatListingPrice(
                  facts.priceAmount,
                  facts.priceCurrency,
                )}
                marks={
                  <Badge variant="secondary">
                    {basis === null ? "Por otro aviso" : BASIS_LABELS[basis]}
                  </Badge>
                }
                decision={
                  basis === null ? null : (
                    <MatchDecision
                      a={listingKey}
                      b={key}
                      label={facts.addressDeclared ?? key}
                      linked
                    />
                  )
                }
              />
            );
          })}
          {candidates.map(({ other, match }) => {
            const listing = market.listings.get(other)!;
            const facts = listing.revisions.at(-1)!.facts;
            return (
              <SameHouseRow
                key={other}
                portal={listing.source}
                slug={other}
                address={facts.addressDeclared}
                detail={[PORTAL_LABELS[listing.source], facts.agency]}
                price={formatListingPrice(
                  facts.priceAmount,
                  facts.priceCurrency,
                )}
                marks={
                  <>
                    <Badge
                      variant="outline"
                      className="border-info-border bg-info-surface text-info"
                    >
                      Candidato
                    </Badge>
                    {evidenceChips(match.evidence).map((chip) => (
                      <Badge key={chip} variant="outline">
                        {chip}
                      </Badge>
                    ))}
                  </>
                }
                decision={
                  <MatchDecision
                    a={listingKey}
                    b={other}
                    label={facts.addressDeclared ?? other}
                  />
                }
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SameHouseRow({
  portal,
  slug,
  address,
  detail,
  price,
  marks,
  decision,
}: {
  readonly slug: string;
  readonly address: string | null;
  readonly detail: readonly (string | null)[];
  readonly portal: RealEstatePortal;
  readonly price: string;
  readonly marks: ReactNode;
  readonly decision: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 p-3 md:flex-row md:items-center md:gap-4">
      <div className="flex min-w-0 items-baseline justify-between gap-3 md:w-80 md:shrink-0">
        <div className="min-w-0">
          <Link
            href={`/inmuebles/${slug}` as Route}
            className="block truncate font-medium underline-offset-4 hover:underline"
          >
            {address ?? "Sin dirección publicada"}
          </Link>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <PortalIcon portal={portal} decorative />
            {detail.filter((part) => part !== null).join(" · ")}
          </span>
        </div>
        <span className="numeric shrink-0 text-sm font-medium whitespace-nowrap">
          {price}
        </span>
      </div>
      <div className="flex flex-1 flex-wrap items-center gap-1">{marks}</div>
      {decision === null ? null : <div className="md:shrink-0">{decision}</div>}
    </li>
  );
}
