import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ListingNegotiation } from "@/modules/real-estate/application/listing-negotiation";
import {
  NEGOTIATION_LEVERAGE_VERSION,
  NEGOTIATION_PARAMETERS,
  type NegotiationLevers,
} from "@/modules/real-estate/domain/negotiation-leverage";
import { NEGOTIATION_LOG_VERSION } from "@/modules/real-estate/domain/negotiation-log";
import { formatPercent } from "@/modules/valuation/domain/display-format";

import { formatListingPrice } from "./listing-format";
import { CaseChooser, OfferForm, OutcomeChooser } from "./negotiation-controls";
import { OUTCOME_LABELS, PARTY_LABELS, money } from "./negotiation-labels";
import { DEAL_KIND_LABELS } from "./portfolio-labels";

const BINDING_COPY = {
  p50: "la referencia (p50)",
  asking: "lo que pide",
  case: "el caso",
} as const;

/** La posición de cada marca en la barra, 0–100. */
function scaleOf(values: readonly number[]) {
  const low = Math.min(...values) * 0.92;
  const high = Math.max(...values) * 1.05;
  return (value: number) => ((value - low) / (high - low)) * 100;
}

const shortDate = (on: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${on}T00:00:00Z`));

/**
 * La negociación de un aviso (`F13-09`): el rango de oferta y el punto de
 * retirada (`negotiation-leverage-1.0.0`), las palancas con su cifra y el
 * registro que lleva el owner (`negotiation-log-1.0.0`). El portal no contacta
 * a nadie ni propone mensajes: son cifras con origen.
 */
export function NegotiationSection({
  listing,
  negotiation,
  today,
}: {
  readonly listing: string;
  readonly negotiation: ListingNegotiation;
  readonly today: string;
}) {
  const { leverage, state, offers, cases } = negotiation;
  return (
    <section
      aria-labelledby="negotiation-title"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2
            id="negotiation-title"
            className="flex items-center gap-0.5 text-lg font-semibold"
          >
            Negociación
            <InfoTip title="Rango y retirada">
              <p>
                Rango: del menor entre el p25 y el{" "}
                {NEGOTIATION_PARAMETERS.floorFractionOfAsking * 100} % de lo que
                pide, al menor entre el p50 y lo que pide.
              </p>
              <p>
                Retirada: el menor entre el p50, lo que pide y el precio máximo
                del caso elegido, congelado al elegirlo.
              </p>
              <p>
                Reglas{" "}
                <code className="font-mono">
                  {NEGOTIATION_LEVERAGE_VERSION}
                </code>{" "}
                y <code className="font-mono">{NEGOTIATION_LOG_VERSION}</code>.
              </p>
            </InfoTip>
          </h2>
          {state.entries === 0 ? null : (
            <Badge variant="outline">{OUTCOME_LABELS[state.status]}</Badge>
          )}
        </div>
        <OutcomeChooser listing={listing} status={state.status} today={today} />
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        {leverage.status === "computed" ? (
          <RangeBlock leverage={leverage} offers={offers} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Sin rango:{" "}
            {leverage.gaps
              .map((gap) =>
                gap === "no_price"
                  ? "sin precio en dólares"
                  : "sin banda de referencia",
              )
              .join(" y ")}
            .
          </p>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Caso con el que negocio</h3>
          <CaseChooser
            listing={listing}
            cases={cases}
            chosen={state.chosenCase?.dealCase ?? null}
          />
        </div>

        <Levers levers={leverage.levers} />
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">
          Ofertas
          <span className="numeric ml-1.5 font-normal text-muted-foreground">
            {offers.length}
          </span>
        </h3>
        {offers.length === 0 ? null : (
          <Table containerLabel="Ofertas y contraofertas, tabla desplazable">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Fecha</TableHead>
                <TableHead scope="col">Quién</TableHead>
                <TableHead scope="col" className="text-right">
                  Monto
                </TableHead>
                <TableHead scope="col" className="text-right">
                  USD
                </TableHead>
                <TableHead scope="col">Condiciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {offers.map((offer) => (
                <TableRow key={offer.sequence}>
                  <TableCell className="numeric whitespace-nowrap">
                    <time dateTime={offer.occurredOn}>
                      {shortDate(offer.occurredOn)}
                    </time>
                  </TableCell>
                  <TableCell>{PARTY_LABELS[offer.party]}</TableCell>
                  <TableCell className="numeric text-right whitespace-nowrap">
                    {formatListingPrice(offer.amount, offer.currency)}
                  </TableCell>
                  <TableCell className="numeric text-right whitespace-nowrap">
                    {offer.usd === null ? (
                      <span className="text-xs text-muted-foreground">
                        sin tipo de cambio
                      </span>
                    ) : (
                      <>
                        {money(offer.usd)}
                        {offer.rateOn === null ? null : (
                          <span className="block text-xs text-muted-foreground">
                            mayorista BCRA {shortDate(offer.rateOn)}
                          </span>
                        )}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {offer.conditions ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <OfferForm listing={listing} today={today} />
      </div>
    </section>
  );
}

function RangeBlock({
  leverage,
  offers,
}: {
  readonly leverage: Extract<
    ListingNegotiation["leverage"],
    { status: "computed" }
  >;
  readonly offers: ListingNegotiation["offers"];
}) {
  const { range, walkAway, askingUsd } = leverage;
  const lastOf = (party: "owner" | "seller") =>
    [...offers]
      .reverse()
      .find((offer) => offer.party === party && offer.usd !== null)?.usd ??
    null;
  const ownerLast = lastOf("owner");
  const sellerLast = lastOf("seller");
  const at = scaleOf(
    [range.lowUsd, askingUsd, walkAway.usd, ownerLast, sellerLast].filter(
      (value): value is number => value !== null,
    ),
  );
  const chosen = walkAway.chosenCase;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile
          variant="inset"
          size="default"
          label="Rango de oferta"
          value={`${money(range.lowUsd)}–${new Intl.NumberFormat("es-AR").format(range.highUsd)}`}
          className="sm:col-span-2 xl:col-span-1"
        />
        <StatTile
          variant="inset"
          size="default"
          label="Retirada"
          value={money(walkAway.usd)}
          detail={`fija ${BINDING_COPY[walkAway.binding]}${
            chosen === null ? "" : ` · ${DEAL_KIND_LABELS[chosen.dealCase]}`
          }`}
        />
        <StatTile
          variant="inset"
          size="default"
          label="Pide"
          value={money(askingUsd)}
          detail={`p50 ${money(leverage.band.p50)}`}
        />
      </div>

      {range.askingBelowP25 ||
      walkAway.noCaseChosen ||
      walkAway.caseBelowRangeUsd !== null ||
      walkAway.caseMoved !== null ? (
        <div className="flex flex-wrap gap-2">
          {range.askingBelowP25 ? (
            <Badge variant="outline">Pide en el p25 o debajo</Badge>
          ) : null}
          {walkAway.noCaseChosen ? (
            <Badge variant="outline">Sin caso elegido</Badge>
          ) : null}
          {walkAway.caseBelowRangeUsd !== null ? (
            <Badge
              variant="outline"
              className="numeric border-warning-border bg-warning-surface text-warning"
            >
              El caso no cierra en el rango · −
              {money(walkAway.caseBelowRangeUsd)}
            </Badge>
          ) : null}
          {walkAway.caseMoved !== null ? (
            <Badge variant="outline" className="numeric">
              {walkAway.caseMoved.maxPurchaseUsd === null
                ? "El caso hoy no se calcula"
                : `El caso hoy: hasta ${money(walkAway.caseMoved.maxPurchaseUsd)}`}
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* El dibujo repite las cifras de arriba y la tabla de ofertas: es aria-hidden. */}
      <div aria-hidden="true" className="flex flex-col gap-2">
        <div className="relative h-14">
          <div className="absolute top-8 right-0 left-0 h-2 rounded-full bg-muted" />
          <div
            className="absolute top-8 h-2 rounded-full bg-chart-1/35"
            style={{
              left: `${at(range.lowUsd)}%`,
              width: `${Math.max(at(range.highUsd) - at(range.lowUsd), 0.5)}%`,
            }}
          />
          <div
            className="absolute top-6 h-6 w-0.5 -translate-x-1/2 rounded-full bg-negative"
            style={{ left: `${at(walkAway.usd)}%` }}
          />
          {sellerLast === null ? null : (
            <span
              className="absolute top-[1.875rem] size-3 -translate-x-1/2 rotate-45 border-2 border-background bg-chart-2"
              style={{ left: `${at(sellerLast)}%` }}
            />
          )}
          {ownerLast === null ? null : (
            <span
              className="absolute top-[1.875rem] size-3 -translate-x-1/2 rounded-full border-2 border-background bg-chart-1"
              style={{ left: `${at(ownerLast)}%` }}
            />
          )}
          <span
            className={`numeric absolute top-0 text-xs font-medium whitespace-nowrap ${
              at(askingUsd) > 75 ? "-translate-x-full" : "-translate-x-1/2"
            }`}
            style={{ left: `${at(askingUsd)}%` }}
          >
            Pide {money(askingUsd)}
          </span>
          <span
            className="absolute top-9 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground"
            style={{ left: `${at(askingUsd)}%` }}
          />
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-full bg-chart-1/35" />
            rango de oferta
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 rounded-full bg-negative" />
            retirada
          </span>
          {ownerLast === null ? null : (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-chart-1" />
              mi última oferta
            </span>
          )}
          {sellerLast === null ? null : (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rotate-45 bg-chart-2" />
              última contraoferta
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function Levers({ levers }: { readonly levers: NegotiationLevers }) {
  const cut =
    levers.priceCutTotal === null || !(levers.priceCuts! > 0)
      ? null
      : formatPercent(levers.priceCutTotal, { scale: 1 });
  const items: { label: string; value: string; detail?: string }[] = [
    {
      label: "Días publicado",
      value: levers.daysListed === null ? "—" : `≥ ${levers.daysListed}`,
      detail:
        levers.stale === null
          ? undefined
          : levers.stale.stale === null
            ? "estancado: sin medir"
            : levers.stale.stale
              ? `estancado · p75 ${levers.stale.p75Days} días`
              : `p75 ${levers.stale.p75Days} días`,
    },
    {
      label: "Bajas",
      value: levers.priceCuts === null ? "—" : String(levers.priceCuts),
      detail: cut === null ? undefined : `−${cut} acumulado`,
    },
    {
      label: "Republicaciones",
      value: levers.relists === null ? "—" : String(levers.relists),
    },
    {
      label: "Dispersión",
      value:
        levers.duplicateSpread === null
          ? "—"
          : formatPercent(levers.duplicateSpread, { scale: 1 }),
      detail:
        levers.duplicateSpread === null
          ? levers.activeListings === null
            ? undefined
            : "un solo aviso"
          : `${levers.activeListings} avisos`,
    },
    {
      label: "Percentil",
      value: levers.percentile === null ? "—" : String(levers.percentile),
      detail: levers.percentile === null ? "sin banda" : "en la banda",
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-0.5 text-sm font-medium">
        Palancas
        <InfoTip title="De dónde sale cada cifra">
          <p>
            Días desde el primer avistaje de la casa en el barrido: siempre «al
            menos». Bajas y republicaciones de la misma oficina; dispersión
            entre los avisos activos de la misma casa.
          </p>
        </InfoTip>
      </h3>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="numeric text-base font-medium">{item.value}</dd>
            {item.detail === undefined ? null : (
              <dd className="text-xs text-muted-foreground">{item.detail}</dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
