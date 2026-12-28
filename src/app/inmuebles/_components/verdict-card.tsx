import {
  Check,
  CircleAlert,
  FileWarning,
  HardHat,
  Ruler,
  Scale,
  UsersRound,
  SignalHigh,
  SignalLow,
  SignalMedium,
  CircleCheck,
  CircleMinus,
  CircleX,
  Eye,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  AreaEstimate,
  AvmBand,
} from "@/modules/real-estate/domain/avm-comparable";
import type {
  LeanBestUse,
  LeanStress,
} from "@/modules/real-estate/domain/best-use";
import {
  bestUseVerdict,
  isCandidate,
  priceGauge,
  stressVerdict,
  type ListingVerdict,
  type Verdict,
} from "@/modules/real-estate/domain/best-use-verdict";
import type { DealBreakeven } from "@/modules/real-estate/domain/deal-breakeven";
import type { DealFigures } from "@/modules/real-estate/domain/deal-figures";
import type { QualityReason } from "@/modules/real-estate/domain/listing-quality";
import {
  CLEAN_TITLE,
  type TitleMarks,
  type TitleRisk,
} from "@/modules/real-estate/domain/listing-title";
import type { LocationTier } from "@/modules/real-estate/domain/location-tier";
import {
  STRESS_VALUE_QUANTILES,
  type DealStress,
} from "@/modules/real-estate/domain/deal-stress";
import type { DealKind } from "@/modules/real-estate/domain/deal-kinds";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import type { PriceCut } from "@/modules/real-estate/domain/listing-price-history";
import {
  pairsQuestionSale,
  type ZonePairs,
} from "@/modules/real-estate/domain/zone-pairs";

import { BreakevenStrip } from "./breakeven";
import { FiguresLine } from "./deal-figures";
import { ListingPhoto } from "./listing-photo";
import { PortalMarks } from "./portal-marks";
import { DEAL_KIND_LABELS } from "./portfolio-labels";
import {
  DEAL_KIND_ICONS,
  noBusinessText,
  stressHeadline,
} from "./verdict-labels";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const money = (value: number) => `USD ${integer.format(value)}`;

type ComputedStress = Extract<DealStress, { status: "computed" }>;

/** `review`: el aviso no se puede creer todavía (`listing-quality-1.0.0`). */
type ShownVerdict = ListingVerdict;

export const VERDICT_STYLE: Readonly<
  Record<
    ShownVerdict,
    {
      readonly label: string;
      readonly icon: LucideIcon;
      readonly pill: string;
      readonly text: string;
      /** El tramo entre lo que cierra y lo que pide. */
      readonly gap: string;
    }
  >
> = {
  passes: {
    label: "Pasa",
    icon: CircleCheck,
    pill: "border-positive-border bg-positive-surface text-positive",
    text: "text-positive",
    gap: "bg-positive-fill",
  },
  almost: {
    label: "A negociar",
    icon: CircleAlert,
    pill: "border-warning-border bg-warning-surface text-warning",
    text: "text-warning",
    gap: "bg-warning-fill",
  },
  no: {
    label: "No",
    icon: CircleX,
    pill: "text-muted-foreground",
    text: "text-foreground",
    gap: "bg-muted-foreground/45",
  },
  none: {
    label: "Sin negocio",
    icon: CircleMinus,
    pill: "text-muted-foreground",
    text: "text-foreground",
    gap: "bg-muted-foreground/45",
  },
  review: {
    label: "Revisar",
    icon: Eye,
    pill: "border-warning-border bg-warning-surface text-warning",
    text: "text-foreground",
    gap: "bg-muted-foreground/45",
  },
};

/** Por qué un aviso está en «Revisar», en pocas palabras. */
export const REVIEW_REASON_LABELS: Readonly<Record<QualityReason, string>> = {
  far_below_band: "Lejos de los parecidos",
  bottom_percentile_unseen: "Muy barato, sin ficha",
  surfaces_incoherent: "Superficies que no cierran",
  area_missing: "Sin superficie",
  below_land_value: "Debajo de su tierra",
};

export const TITLE_RISK_LABELS: Readonly<Record<TitleRisk, string>> = {
  boleto_only: "Sólo boleto",
  possession: "Posesión",
};

/** Lo que el aviso le suma al veredicto (`F15-01`). */
export type ListingFlags = {
  readonly reasons?: readonly QualityReason[];
  /** El veredicto con la obra completa cuando el estado no se publica. */
  readonly ifFullWorks?: Verdict | null;
  readonly title?: TitleMarks;
  readonly almostWithin?: number;
  /** Los pares de la zona al lado del p50 (`zone-pairs-1.0.0`). */
  readonly zonePairs?: ZonePairs;
  /** Sólo si los m² cubiertos se estimaron por el lote. */
  readonly areaEstimate?: AreaEstimate;
};

/** Lo que una tarjeta necesita para decir su veredicto. */
export type VerdictReading = {
  readonly verdict: ShownVerdict;
  readonly kind: DealKind | null;
  readonly headline: string;
  readonly stress: LeanStress | null;
  readonly reasons: readonly QualityReason[];
  /** Pasa o casi sólo si la obra no es completa: «si está bien». */
  readonly ifGood: boolean;
  readonly title: TitleMarks;
  /** Qué tiene que salir bien en el negocio (`F15-02`), si se calculó. */
  readonly breakeven: DealBreakeven | null;
  /** Capital, plazo y ganancia (`F15-18`), si se calcularon. */
  readonly figures: DealFigures | null;
  /**
   * Cuánto menos piden los pares de la zona, si pasa o casi vendiendo la casa a
   * una referencia que ellos no acompañan; si no, `null`.
   */
  readonly pairsGap: number | null;
  /** Los m² con que se calculó, si se estimaron por el lote. */
  readonly areaEstimate: AreaEstimate | null;
};

function flagged(
  base: Pick<
    VerdictReading,
    "kind" | "headline" | "stress" | "breakeven" | "figures"
  >,
  verdict: Verdict,
  flags: ListingFlags,
): VerdictReading {
  const reasons = flags.reasons ?? [];
  const review = reasons.length > 0;
  return {
    ...base,
    verdict: review ? "review" : verdict,
    headline: review
      ? reasons.map((reason) => REVIEW_REASON_LABELS[reason]).join(" · ")
      : base.headline,
    reasons,
    ifGood:
      !review &&
      isCandidate(verdict) &&
      flags.ifFullWorks != null &&
      flags.ifFullWorks !== verdict,
    title: flags.title ?? CLEAN_TITLE,
    pairsGap:
      !review &&
      isCandidate(verdict) &&
      flags.zonePairs?.status === "compared" &&
      pairsQuestionSale(flags.zonePairs, base.kind)
        ? flags.zonePairs.gap
        : null,
    areaEstimate: flags.areaEstimate ?? null,
  };
}

export function readStressVerdict(
  stress: LeanStress,
  flags: ListingFlags = {},
  extras: {
    readonly breakeven?: DealBreakeven | null;
    readonly figures?: DealFigures | null;
  } = {},
): VerdictReading {
  return flagged(
    {
      kind: stress.kind,
      headline: stressHeadline(stress),
      stress,
      breakeven: extras.breakeven ?? null,
      figures: extras.figures ?? null,
    },
    stressVerdict(stress, flags.almostWithin),
    flags,
  );
}

export function readBestUseVerdict(
  use: LeanBestUse | null,
  flags: ListingFlags = {},
): VerdictReading {
  if (use === null || use.best === null)
    return flagged(
      {
        kind: null,
        headline: noBusinessText(use),
        stress: null,
        breakeven: null,
        figures: null,
      },
      bestUseVerdict(use),
      flags,
    );
  return readStressVerdict(use.best.stress, flags, use.best);
}

/** Las señales de una casa de la lista, como las lee la tarjeta. */
export function flagsOf(item: {
  readonly quality: { readonly reasons: readonly QualityReason[] };
  readonly ifFullWorks: Verdict | null;
  readonly title: TitleMarks;
  readonly zonePairs?: ZonePairs;
  readonly areaEstimate?: AreaEstimate;
}): ListingFlags {
  return {
    reasons: item.quality.reasons,
    ifFullWorks: item.ifFullWorks,
    title: item.title,
    zonePairs: item.zonePairs,
    areaEstimate: item.areaEstimate,
  };
}

/** La marca de los pares: cuánto menos piden, con su explicación. */
export function PairsMark({
  gap,
  compact = false,
}: {
  readonly gap: number;
  readonly compact?: boolean;
}) {
  const text = `Pares −${integer.format(Math.abs(gap) * 100)} %`;
  const title = `${text}: las viviendas parecidas de la zona piden menos que la referencia con que se calcula la venta`;
  return compact ? (
    <span title={title} className="inline-flex shrink-0 text-warning">
      <UsersRound role="img" aria-label={text} className="size-3.5" />
    </span>
  ) : (
    <Badge
      variant="outline"
      title={title}
      className="numeric border-warning-border text-warning"
    >
      <UsersRound aria-hidden="true" />
      {text}
    </Badge>
  );
}

function VerdictPill({ verdict }: { readonly verdict: ShownVerdict }) {
  const { label, icon: Icon, pill } = VERDICT_STYLE[verdict];
  return (
    <Badge variant="outline" className={pill}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  );
}

/** Lo que condiciona el veredicto: el título y el estado sin publicar. */
function VerdictQualifiers({ reading }: { readonly reading: VerdictReading }) {
  const { title, ifGood, pairsGap, areaEstimate } = reading;
  if (
    title.verdictMark === null &&
    !title.succession &&
    !ifGood &&
    pairsGap === null &&
    areaEstimate === null
  )
    return null;
  return (
    <ul aria-label="Condiciones" className="flex flex-wrap gap-1">
      {title.verdictMark === null ? null : (
        <li>
          <Badge
            variant="outline"
            className="border-warning-border text-warning"
          >
            <FileWarning aria-hidden="true" />
            {TITLE_RISK_LABELS[title.verdictMark]}
          </Badge>
        </li>
      )}
      {ifGood ? (
        <li>
          <Badge
            variant="outline"
            title="No publica estado: con obra completa no pasa"
          >
            <HardHat aria-hidden="true" />
            Si está bien
          </Badge>
        </li>
      ) : null}
      {areaEstimate === null ? null : (
        <li>
          <Badge
            variant="outline"
            title={`El aviso publica el lote y no los metros cubiertos: serían entre ${integer.format(areaEstimate.fromM2)} y ${integer.format(areaEstimate.toM2)} m²`}
          >
            <Ruler aria-hidden="true" />
            m² estimados
          </Badge>
        </li>
      )}
      {pairsGap === null ? null : (
        <li>
          <PairsMark gap={pairsGap} />
        </li>
      )}
      {title.succession ? (
        <li>
          <Badge variant="outline" className="text-muted-foreground">
            <Scale aria-hidden="true" />
            Sucesión
          </Badge>
        </li>
      ) : null}
    </ul>
  );
}

const TIER_ICONS: Readonly<Record<LocationTier, LucideIcon>> = {
  high: SignalHigh,
  mid: SignalMedium,
  low: SignalLow,
};

export const LOCATION_TIER_LABELS: Readonly<Record<LocationTier, string>> = {
  high: "Ubicación alta",
  mid: "Ubicación media",
  low: "Ubicación baja",
};

/** El tercil del valor de la tierra (`location-tier-1.0.0`), con ícono. */
export function LocationTierMark({
  tier,
  compact = false,
}: {
  readonly tier: LocationTier | null;
  readonly compact?: boolean;
}) {
  if (tier === null) return null;
  const Icon = TIER_ICONS[tier];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
      title={`${LOCATION_TIER_LABELS[tier]}: tercil del valor de la tierra de IDECOR`}
    >
      <Icon
        aria-hidden={compact ? undefined : true}
        role={compact ? "img" : undefined}
        aria-label={compact ? LOCATION_TIER_LABELS[tier] : undefined}
        className={cn("size-3.5", tier === "high" && "text-foreground")}
      />
      {compact ? null : LOCATION_TIER_LABELS[tier]}
    </span>
  );
}

function KindMark({ kind }: { readonly kind: DealKind }) {
  const Icon = DEAL_KIND_ICONS[kind];
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
      <Icon aria-hidden="true" className="size-3.5" />
      {DEAL_KIND_LABELS[kind]}
    </span>
  );
}

function Figures({
  left,
  was,
  right,
  rightMark,
}: {
  readonly left: string;
  /** Lo que pedía antes de la última baja. */
  readonly was: number | null;
  readonly right: { readonly label: string; readonly value: string };
  readonly rightMark: string;
}) {
  return (
    <dl className="flex items-start justify-between gap-3">
      <div>
        <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-foreground"
          />
          Pide
        </dt>
        <dd className="numeric font-semibold whitespace-nowrap">
          {was === null ? null : (
            <del className="mr-1.5 text-sm font-normal text-muted-foreground">
              <span className="sr-only">antes </span>
              {integer.format(was)}
            </del>
          )}
          {left}
        </dd>
      </div>
      <div className="text-right">
        <dt className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className={cn("h-3 w-0.5 rounded-full", rightMark)}
          />
          {right.label}
        </dt>
        <dd className="numeric font-semibold whitespace-nowrap">
          {right.value}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Lo que pide contra hasta dónde cierra, desde cero: el tramo fuerte es lo que
 * sobra (pasa) o lo que hay que bajar. Las cifras van escritas abajo, así que
 * el dibujo es `aria-hidden`.
 */
function PriceGauge({
  reading,
  was,
}: {
  readonly reading: VerdictReading & { readonly stress: LeanStress };
  readonly was: number | null;
}) {
  const { stress, verdict } = reading;
  const max = stress.strict.maxPurchaseUsd;
  const at = priceGauge(stress.priceUsd, max);
  const start = Math.min(at.price, at.max);
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="relative h-4">
        <div className="absolute inset-x-0 top-1 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="absolute inset-y-0 left-0 bg-positive-fill/30"
            style={{ width: `${start}%` }}
          />
          <div
            className={cn("absolute inset-y-0", VERDICT_STYLE[verdict].gap)}
            style={{
              left: `${start}%`,
              width: `${Math.abs(at.price - at.max)}%`,
            }}
          />
        </div>
        {max > 0 ? (
          <span
            className="absolute top-0 h-4 w-0.5 -translate-x-1/2 rounded-full bg-positive-fill"
            style={{ left: `${at.max}%` }}
          />
        ) : null}
        <span
          className="absolute top-2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
          style={{ left: `${at.price}%` }}
        />
      </div>
      <Figures
        left={money(stress.priceUsd)}
        was={was}
        right={{
          label: "Cierra hasta",
          value: max > 0 ? money(max) : "—",
        }}
        rightMark="bg-positive-fill"
      />
    </div>
  );
}

/** Sin negocio: dónde cae lo que pide entre avisos parecidos. */
function BandGauge({
  priceUsd,
  band,
  was,
}: {
  readonly priceUsd: number;
  readonly band: AvmBand;
  readonly was: number | null;
}) {
  const top = Math.max(priceUsd, band.p75) * 1.06;
  const at = (value: number) => (value / top) * 100;
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="relative h-4">
        <div className="absolute inset-x-0 top-1 h-2 rounded-full bg-muted" />
        <div
          className="absolute top-1 h-2 bg-chart-1/35"
          style={{
            left: `${at(band.p25)}%`,
            width: `${at(band.p75) - at(band.p25)}%`,
          }}
        />
        <span
          className="absolute top-0 h-4 w-0.5 -translate-x-1/2 rounded-full bg-chart-1"
          style={{ left: `${at(band.p50)}%` }}
        />
        <span
          className="absolute top-2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
          style={{ left: `${at(priceUsd)}%` }}
        />
      </div>
      <Figures
        left={money(priceUsd)}
        was={was}
        right={{ label: "Parecidos (p50)", value: money(band.p50) }}
        rightMark="bg-chart-1"
      />
    </div>
  );
}

/**
 * Lo que pedía antes de bajar, para tacharlo al lado: sólo si la baja es en
 * dólares y sigue siendo lo que pide.
 */
export function priceBeforeCut(
  cut: PriceCut | null | undefined,
  priceUsd: number,
): number | null {
  return cut != null &&
    cut.to.currency === "USD" &&
    Math.round(Number(cut.to.amount)) === Math.round(priceUsd)
    ? Math.round(Number(cut.from.amount))
    : null;
}

export function VerdictGauge({
  reading,
  priceUsd,
  band,
  cut,
}: {
  readonly reading: VerdictReading;
  readonly priceUsd: number;
  readonly band: AvmBand | null;
  readonly cut?: PriceCut | null;
}) {
  const was = priceBeforeCut(cut, priceUsd);
  if (reading.stress !== null)
    return (
      <PriceGauge reading={{ ...reading, stress: reading.stress }} was={was} />
    );
  if (band !== null)
    return <BandGauge priceUsd={priceUsd} band={band} was={was} />;
  return <span className="numeric font-semibold">{money(priceUsd)}</span>;
}

/** El veredicto en dos renglones: pasa o no con qué negocio, y cuánto. */
export function VerdictHeadline({
  reading,
  large = false,
}: {
  readonly reading: VerdictReading;
  readonly large?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <VerdictPill verdict={reading.verdict} />
        {reading.kind === null ? null : <KindMark kind={reading.kind} />}
      </div>
      <VerdictQualifiers reading={reading} />
      <p
        className={cn(
          "numeric leading-tight font-semibold tracking-tight",
          large ? "text-3xl" : "text-xl",
          VERDICT_STYLE[reading.verdict].text,
        )}
      >
        {reading.headline}
      </p>
    </div>
  );
}

/** Aparte del negocio: qué deja si se alquila, en un renglón. */
export function RentVerdict({
  stress,
  reasons,
}: {
  readonly stress: LeanStress;
  readonly reasons: readonly QualityReason[];
}) {
  const reading = readStressVerdict(stress, { reasons });
  const { icon: Icon, label, text } = VERDICT_STYLE[reading.verdict];
  const max = stress.strict.maxPurchaseUsd;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-sm">
      <KindMark kind="rent" />
      <span
        className={cn("numeric flex items-center gap-1.5 font-medium", text)}
      >
        <Icon role="img" aria-label={label} className="size-4" />
        {reading.headline}
      </span>
      <span className="numeric ml-auto whitespace-nowrap text-muted-foreground">
        {max > 0 ? `hasta ${money(max)}` : "no cierra"}
      </span>
    </p>
  );
}

export function VerdictGrid({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <ol aria-label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {children}
    </ol>
  );
}

/**
 * La foto al tope de una tarjeta, hasta sus bordes. Sin foto guarda el lugar para
 * alinear la fila; en una sola columna no hay con qué alinear.
 */
export function CardPhoto({ url }: { readonly url: string | null }) {
  return (
    <ListingPhoto
      url={url}
      className={cn(
        "-mx-4 -mt-4 aspect-2/1 rounded-t-xl",
        url === null && "max-sm:hidden",
      )}
    />
  );
}

/**
 * Un inmueble de un vistazo (`F13-21`): veredicto, mejor uso, hasta
 * dónde cierra, lo que deja y el medidor de precio. Toda la tarjeta abre la ficha, donde está lo demás.
 */
export function VerdictCard({
  listing,
  address,
  meta,
  reading,
  priceUsd,
  band,
  cut,
  photo,
  portals,
  marks,
  actions,
  tier,
}: {
  readonly listing: string;
  readonly address: string | null;
  readonly meta: readonly (string | null)[];
  readonly reading: VerdictReading;
  readonly priceUsd: number;
  readonly band: AvmBand | null;
  readonly cut?: PriceCut | null;
  /** Sin la propiedad no hay lugar para la foto; `null`, el lugar vacío. */
  readonly photo?: string | null;
  readonly portals: readonly RealEstatePortal[];
  readonly marks?: ReactNode;
  readonly actions?: ReactNode;
  /** El tercil de ubicación; ausente donde no se mide. */
  readonly tier?: LocationTier | null;
}) {
  return (
    <li className="relative flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4 shadow-xs ring-1 ring-foreground/10 transition-shadow focus-within:ring-ring hover:ring-foreground/30 motion-reduce:transition-none">
      {photo === undefined ? null : <CardPhoto url={photo} />}
      <VerdictHeadline reading={reading} />
      <div className="min-w-0">
        <Link
          href={`/inmuebles/${listing}` as Route}
          className="block truncate font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {address ?? "Sin dirección publicada"}
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          {tier === undefined ? null : <LocationTierMark tier={tier} compact />}
          <p className="numeric truncate text-xs text-muted-foreground">
            {meta.filter((part) => part !== null).join(" · ")}
          </p>
          <PortalMarks portals={portals} className="ml-auto" />
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <VerdictGauge
          reading={reading}
          priceUsd={priceUsd}
          band={band}
          cut={cut}
        />
        {isCandidate(reading.verdict) ? (
          <>
            <FiguresLine figures={reading.figures} />
            <BreakevenStrip breakeven={reading.breakeven} />
          </>
        ) : null}
      </div>
      {marks}
      {actions === undefined ? null : (
        <div className="relative z-10 border-t pt-3">{actions}</div>
      )}
    </li>
  );
}

/** Qué se mueve entre baja y alta, cuando no es el precio de venta. */
const SCENARIO_AXIS: Readonly<Partial<Record<DealKind, string>>> = {
  livein: "Valor",
  rent: "Alquiler",
  parking: "Alquiler",
};

const VALUE_LABELS = { p25: "Baja", p50: "Media", p75: "Alta" } as const;

/**
 * Los escenarios de `deal-stress`: a cuánto se vende por cuánto sale la
 * obra. Cada celda dice con ícono si cierra y hasta qué precio; el recuadro es
 * el que decide el veredicto.
 */
export function ScenarioTable({ stress }: { readonly stress: ComputedStress }) {
  const worksFactors = [
    ...new Set(stress.scenarios.map((scenario) => scenario.worksFactor)),
  ];
  return (
    <table className="numeric w-full table-fixed border-separate border-spacing-1 text-sm">
      <caption className="pb-1 text-left text-xs text-muted-foreground">
        Cierra en {stress.closing} de {stress.scenarios.length} · precio máximo
        en miles de USD
      </caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="w-20 text-left font-normal">
            {SCENARIO_AXIS[stress.kind] ?? "Venta"}
          </th>
          {STRESS_VALUE_QUANTILES.map((value) => (
            <th key={value} scope="col" className="font-normal">
              {VALUE_LABELS[value]}
              <span className="sr-only"> ({value})</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {worksFactors.map((works) => (
          <tr key={works}>
            <th
              scope="row"
              className="text-left text-xs font-normal text-muted-foreground"
            >
              Obra
              {works === 1
                ? null
                : ` +${integer.format(Math.round((works - 1) * 100))} %`}
            </th>
            {STRESS_VALUE_QUANTILES.map((value) => {
              const scenario = stress.scenarios.find(
                (item) => item.value === value && item.worksFactor === works,
              )!;
              const { strict } = scenario;
              const Icon = scenario.closes ? Check : X;
              return (
                <td
                  key={value}
                  className={cn(
                    "rounded-md px-1 py-1.5 text-center",
                    scenario.closes
                      ? "bg-positive-surface text-positive"
                      : "bg-muted text-muted-foreground",
                    strict && "font-semibold ring-2 ring-foreground/60",
                  )}
                >
                  <span className="inline-flex items-center gap-1">
                    <Icon aria-hidden="true" className="size-3.5" />
                    <span className="sr-only">
                      {scenario.closes ? "Cierra, hasta " : "No cierra, hasta "}
                    </span>
                    {scenario.maxPurchaseUsd > 0
                      ? integer.format(scenario.maxPurchaseUsd / 1000)
                      : "—"}
                    {strict ? (
                      <span className="sr-only"> (decide el veredicto)</span>
                    ) : null}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
