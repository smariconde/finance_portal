import type { Route } from "next";
import Link from "next/link";

import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import { formatDateTime } from "@/app/_components/trading-format";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  ExclusionReason,
  ListingValuationReading,
} from "@/modules/real-estate/application/listing-valuation";
import {
  comparablesOf,
  segmentOf,
} from "@/modules/real-estate/application/listing-valuation";
import {
  AVM_COMPARABLE_VERSION,
  AVM_PARAMETERS,
  CLOSING_DISCOUNT_VERSION,
  closingPrices,
  type Comparable,
  type SurfaceBasis,
} from "@/modules/real-estate/domain/avm-comparable";
import type { ListingFacts } from "@/modules/real-estate/domain/listing-revisions";
import type { PropertyType } from "@/modules/real-estate/domain/listing-capture";
import { LOT_VALUATION_VERSION } from "@/modules/real-estate/domain/lot-valuation";
import {
  ZONE_PAIRS_PARAMETERS,
  ZONE_PAIRS_VERSION,
  type ZonePairs,
} from "@/modules/real-estate/domain/zone-pairs";

const usd = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${usd.format(value)}`;
const pct = (fraction: number) =>
  `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(fraction * 100)} %`;

/** En plural y minúscula, para «de 207 departamentos». */
const PLURAL_LABELS: Readonly<Record<PropertyType, string>> = {
  house: "casas",
  apartment: "departamentos",
  ph: "PH",
  land: "terrenos",
  parking: "cocheras",
  office: "oficinas",
  retail: "locales",
};

const BASIS_LABELS: Readonly<Record<SurfaceBasis, string>> = {
  covered: "cubierta",
  total: "total",
  land: "de terreno",
};

const EXCLUSION_COPY: Readonly<Record<ExclusionReason, string>> = {
  not_for_sale: "No es una venta",
  not_active: "Dado de baja",
  no_price: "Sin precio publicado",
  no_area: "Sin superficie publicada",
  fx_unavailable: "Sin tipo de cambio del día",
};

const DIFFERENCE_LABELS: Readonly<
  Record<Comparable["differences"][number], string>
> = {
  rooms: "ambientes",
  bathrooms: "baños",
  condition: "estado",
  age: "antigüedad",
  parking: "cochera",
};

function exclusionOf(facts: ListingFacts, active: boolean): ExclusionReason {
  if (facts.operation !== "sale") return "not_for_sale";
  if (!active) return "not_active";
  if (facts.priceAmount === null) return "no_price";
  if (facts.priceCurrency === "ARS") return "fx_unavailable";
  return "no_area";
}

/** La posición de cada marca en la barra, 0–100. */
function scaleOf(values: readonly number[]) {
  const low = Math.min(...values) * 0.9;
  const high = Math.max(...values) * 1.1;
  return (value: number) => ((value - low) / (high - low)) * 100;
}

const beside = (gap: number) =>
  `${pct(Math.abs(gap))} ${gap < 0 ? "debajo" : "arriba"}`;

/**
 * Lo que piden las viviendas más parecidas de la zona, al lado de la referencia
 * (`zone-pairs-1.0.0`, `F15-17`). Lejos de ella se marca; no la corrige.
 */
function ZonePairsRow({ pairs }: { readonly pairs: ZonePairs | null }) {
  if (
    pairs === null ||
    (pairs.status === "not_comparable" && pairs.reason === "not_a_home")
  )
    return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="flex items-center gap-0.5 text-muted-foreground">
        Pares de la zona
        <InfoTip title="Pares de la zona">
          <p>
            La mediana por m² de las viviendas en venta del mismo tipo y los
            mismos dormitorios, con superficie ±
            {pct(ZONE_PAIRS_PARAMETERS.areaTolerance)}, en el barrio y los que
            lo tocan, llevada a esta superficie.
          </p>
          <p>
            Erran más que la referencia, así que no la corrigen: a{" "}
            {ZONE_PAIRS_PARAMETERS.noticePercent} % o más de distancia, conviene
            mirar la casa. Hacen falta {ZONE_PAIRS_PARAMETERS.minPairs}. Regla{" "}
            <code className="font-mono">{ZONE_PAIRS_VERSION}</code>.
          </p>
        </InfoTip>
      </span>
      {pairs.status === "compared" ? (
        <>
          <span className="numeric font-medium">{money(pairs.medianUsd)}</span>
          <span className="numeric text-muted-foreground">
            {beside(pairs.gap)} de la referencia · {pairs.n} pares ·{" "}
            {usd.format(pairs.medianUsdPerM2)} USD/m²
          </span>
          {pairs.notice === null ? null : (
            <Badge
              variant="outline"
              className="border-warning-border bg-warning-surface text-warning"
            >
              {pairs.notice === "below"
                ? "Piden bastante menos"
                : "Piden bastante más"}
            </Badge>
          )}
        </>
      ) : (
        <span className="numeric text-muted-foreground">
          {pairs.status === "too_few"
            ? `Hay ${pairs.n}, hacen falta ${ZONE_PAIRS_PARAMETERS.minPairs}`
            : pairs.reason === "no_bedrooms"
              ? "El aviso no publica dormitorios"
              : "Sin barrio ubicado"}
        </span>
      )}
    </div>
  );
}

/**
 * Dónde cae lo que pide este aviso frente a lo que se pide por avisos como él
 * (`F13-07`, `avm-comparable-1.0.0`). La banda es **predictiva**: el rango en
 * que cae la mitad central de los avisos parecidos, medido con avisos que el
 * modelo no vio. Describe, no recomienda: nunca dice «barato».
 */
export function ReferenceValueSection({
  listingKey,
  facts,
  active,
  valuation,
  zonePairs,
  addressOf,
}: {
  readonly listingKey: string;
  readonly facts: ListingFacts;
  readonly active: boolean;
  readonly valuation: ListingValuationReading;
  readonly zonePairs: ZonePairs | null;
  /** La dirección publicada de otro aviso, para los comparables. */
  readonly addressOf: (key: string) => string | null;
}) {
  const unit = valuation.units.get(listingKey);
  const segment = segmentOf(valuation, facts.propertyType, unit);
  const title = (
    <h2
      id="reference-title"
      className="flex items-center gap-0.5 text-lg font-semibold"
    >
      Valor de referencia
      <InfoTip title="Cómo se calcula">
        <p>
          Un modelo por tipo de propiedad aprende cuánto se pide por m² según
          superficie, ambientes, baños, antigüedad, estado, amenities y barrio.
          Un barrio con pocos avisos se acerca a los barrios que lo tocan, o a
          la ciudad si con vecinos el modelo erraba más.
        </p>
        <p>
          La banda es donde cae la mitad central de los avisos parecidos, medida
          sobre avisos que el modelo no vio. El percentil dice cuántos piden
          menos que lo esperado: 10 es que el 90 % pide más.
        </p>
        <p>
          Es precio pedido, no de cierre. Regla{" "}
          <code className="font-mono">{AVM_COMPARABLE_VERSION}</code>.
        </p>
      </InfoTip>
    </h2>
  );

  if (unit === undefined) {
    return (
      <section
        aria-labelledby="reference-title"
        className="flex flex-col gap-2"
      >
        {title}
        <p className="text-sm text-muted-foreground">
          {EXCLUSION_COPY[exclusionOf(facts, active)]}: este aviso no entra en
          el valor de referencia.
        </p>
      </section>
    );
  }
  if (segment === undefined || segment.status !== "published") {
    return (
      <section
        aria-labelledby="reference-title"
        className="flex flex-col gap-2"
      >
        {title}
        <p className="text-sm text-muted-foreground">
          Sin banda: hay {segment?.n ?? 0} {PLURAL_LABELS[facts.propertyType]}{" "}
          con precio y superficie, y hacen falta {AVM_PARAMETERS.minUnits}.
          Faltan{" "}
          <span className="numeric font-medium text-foreground">
            {segment?.status === "comparable_band_unavailable"
              ? segment.missing
              : AVM_PARAMETERS.minUnits}
          </span>
          .
        </p>
      </section>
    );
  }

  const reading = segment.units.get(unit.key)!;
  const band = reading.bandTotal;
  const asking = Math.round(unit.priceUsd);
  const at = scaleOf([band.p25, band.p75, asking]);
  const comparables = comparablesOf(valuation, listingKey);
  const basis = BASIS_LABELS[segment.surfaceBasis];
  const about = unit.areaEstimate === undefined ? "" : "≈ ";
  const position =
    asking < band.p25
      ? "debajo de la banda"
      : asking > band.p75
        ? "arriba de la banda"
        : "dentro de la banda";

  return (
    <section aria-labelledby="reference-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {title}
        {segment.validation.miscalibrated ? (
          <Badge
            variant="outline"
            className="border-warning-border bg-warning-surface text-warning"
          >
            Mal calibrada
          </Badge>
        ) : null}
        {segment.validation.locationBias.status === "measured" &&
        segment.validation.locationBias.biased ? (
          <Badge
            variant="outline"
            className="border-warning-border bg-warning-surface text-warning"
          >
            Sesgada por ubicación
          </Badge>
        ) : null}
        {unit.areaEstimate === undefined ? null : (
          <span className="flex items-center gap-0.5">
            <Badge variant="outline">m² estimados</Badge>
            <InfoTip title="Valuada por el lote">
              <p>
                El aviso publica el lote y no los metros cubiertos. La
                referencia sale de lo que se pide por casas con ese lote,
                dormitorios, baños, barrio y valor de la tierra, sin usar metros
                estimados.
              </p>
              <p>
                Los cubiertos, entre {usd.format(unit.areaEstimate.fromM2)} y{" "}
                {usd.format(unit.areaEstimate.toM2)} m², se estiman por casas
                parecidas y sólo cuentan para la obra y el USD/m². Al leer la
                ficha se reemplazan por los publicados. Regla{" "}
                <code className="font-mono">{LOT_VALUATION_VERSION}</code>.
              </p>
            </InfoTip>
          </span>
        )}
        {unit.barrio === null ? (
          <Badge variant="outline">Sin barrio</Badge>
        ) : reading.barrioShrunk ? (
          <Badge variant="outline" className="numeric">
            Barrio con pocos avisos · {reading.barrioUnits}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            variant="inset"
            size="default"
            label="Pide"
            value={money(asking)}
            detail={`${about}${usd.format(Math.round(unit.usdPerM2))} USD/m² ${basis}`}
          />
          <StatTile
            variant="inset"
            size="default"
            label="Referencia"
            value={money(band.p50)}
            detail={`${about}${usd.format(reading.bandPerM2.p50)} USD/m² ${basis}`}
          />
          <StatTile
            variant="inset"
            size="sm"
            label="Banda p25–p75"
            value={`${usd.format(band.p25)}–${usd.format(band.p75)}`}
            detail={`USD · ${position}`}
          />
          <StatTile
            variant="inset"
            size="sm"
            label="Percentil"
            value={reading.percentile}
            detail={`de ${segment.n} ${PLURAL_LABELS[facts.propertyType]}`}
          />
        </div>

        {/* El dibujo repite las cifras de arriba: es aria-hidden. */}
        <div aria-hidden="true" className="flex flex-col gap-2">
          <div className="relative h-12">
            <div className="absolute top-7 right-0 left-0 h-2 rounded-full bg-muted" />
            <div
              className="absolute top-7 h-2 rounded-full bg-chart-1/35"
              style={{
                left: `${at(band.p25)}%`,
                width: `${at(band.p75) - at(band.p25)}%`,
              }}
            />
            <div
              className="absolute top-5 h-6 w-0.5 -translate-x-1/2 rounded-full bg-chart-1"
              style={{ left: `${at(band.p50)}%` }}
            />
            <span
              className={`numeric absolute top-0 text-xs font-medium whitespace-nowrap ${
                at(asking) > 75
                  ? "-translate-x-full"
                  : at(asking) < 25
                    ? ""
                    : "-translate-x-1/2"
              }`}
              style={{ left: `${at(asking)}%` }}
            >
              Pide {money(asking)}
            </span>
            <span
              className="absolute top-8 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground"
              style={{ left: `${at(asking)}%` }}
            />
          </div>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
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
        </div>

        <ZonePairsRow pairs={zonePairs} />

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {closingPrices(asking).map(({ discount, priceUsd }) => (
              <div key={discount} className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">
                  {discount === 0
                    ? "Cierre al pedido"
                    : `Cierre −${pct(discount)}`}
                </dt>
                <dd className="numeric font-medium">{money(priceUsd)}</dd>
              </div>
            ))}
          </dl>
          <InfoTip title="Descuento de cierre">
            <p>
              Lo publicado es el precio pedido. Mudafy midió una mediana de 0 %
              entre pedido y cierre (noviembre de 2026), pero es una sola
              inmobiliaria. Regla{" "}
              <code className="font-mono">{CLOSING_DISCOUNT_VERSION}</code>.
            </p>
          </InfoTip>
        </div>
      </div>

      {comparables.length === 0 ? null : (
        <Table containerLabel="Comparables más cercanos, tabla desplazable">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Comparable</TableHead>
              <TableHead scope="col" className="text-right">
                Distancia
              </TableHead>
              <TableHead scope="col" className="text-right">
                m² {basis}
              </TableHead>
              <TableHead scope="col" className="text-right">
                USD/m²
              </TableHead>
              <TableHead scope="col" className="text-right">
                Pide
              </TableHead>
              <TableHead scope="col">Difiere en</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {comparables.map((comparable) => (
              <TableRow key={comparable.key}>
                <TableCell className="max-w-64">
                  <Link
                    href={`/inmuebles/${comparable.key}` as Route}
                    className="block truncate font-medium underline-offset-4 hover:underline"
                  >
                    {addressOf(comparable.key) ?? "Sin dirección publicada"}
                  </Link>
                </TableCell>
                <TableCell className="numeric text-right whitespace-nowrap">
                  {comparable.distanceM === null
                    ? comparable.sameBarrio
                      ? "mismo barrio"
                      : "—"
                    : comparable.distanceM < 1000
                      ? `${comparable.distanceM} m`
                      : `${usd.format(comparable.distanceM / 1000)} km`}
                </TableCell>
                <TableCell className="numeric text-right">
                  {usd.format(comparable.areaM2)}
                </TableCell>
                <TableCell className="numeric text-right">
                  {usd.format(comparable.usdPerM2)}
                </TableCell>
                <TableCell className="numeric text-right whitespace-nowrap">
                  {money(comparable.priceUsd)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {comparable.differences.length === 0
                    ? "—"
                    : comparable.differences
                        .map((difference) => DIFFERENCE_LABELS[difference])
                        .join(", ")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <p className="numeric text-xs text-muted-foreground">
        {segment.n} {PLURAL_LABELS[facts.propertyType]} en venta vistos entre{" "}
        <time dateTime={segment.window.from}>
          {formatDateTime(segment.window.from)}
        </time>{" "}
        y{" "}
        <time dateTime={segment.window.to}>
          {formatDateTime(segment.window.to)}
        </time>{" "}
        · validado en {segment.validation.folds} grupos no vistos: error mediano{" "}
        {pct(segment.validation.medianAbsError)},{" "}
        {pct(segment.validation.coverage)} dentro de p25–p75 ·{" "}
        {segment.barrioPrior === "neighbors"
          ? "un barrio con pocos avisos se apoya en sus vecinos"
          : "un barrio con pocos avisos se apoya en la ciudad"}{" "}
        (k {segment.barrioShrinkK}) ·{" "}
        {unit.landValue === null
          ? "sin valor de la tierra de IDECOR"
          : `tierra IDECOR 2025 ${usd.format(Math.round(unit.landValue))} $/m²`}
        {facts.priceCurrency === "ARS"
          ? " · pesos al mayorista del BCRA del día"
          : ""}
      </p>
    </section>
  );
}
