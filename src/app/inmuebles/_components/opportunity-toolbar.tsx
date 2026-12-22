import type { Route } from "next";
import Link from "next/link";

import { Fold } from "@/app/_components/fold";
import { SectionNav } from "@/app/_components/section-nav";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { BEST_USE_KINDS } from "@/modules/real-estate/domain/best-use";
import {
  VERDICTS,
  type Verdict,
} from "@/modules/real-estate/domain/best-use-verdict";
import { PROPERTY_TYPES } from "@/modules/real-estate/domain/listing-capture";
import { QUALITY_REASONS } from "@/modules/real-estate/domain/listing-quality";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  clearedHref,
  effectiveSort,
  fixedParams,
  hasFilter,
  leadingSort,
  LOCATION_TIER_CODES,
  opportunityHref,
  sortCode,
  viewPath,
  type FocusCode,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import {
  OPPORTUNITY_READINGS,
  SORT_FIRST_DIRECTION,
  type OpportunityReading,
  type OpportunityReadingKind,
  type OpportunitySortKey,
  type OpportunitySummary,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { DEAL_KIND_LABELS } from "./portfolio-labels";
import { REVIEW_REASON_LABELS, VERDICT_STYLE } from "./verdict-card";

const ReviewIcon = VERDICT_STYLE.review.icon;

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * Lo que eligen las tres vistas del mercado —tarjetas, tabla y mapa—: el
 * veredicto, lo que se movió, los filtros y cómo se mira. Todo queda en la
 * URL, así que cambiar de vista conserva la búsqueda.
 */
export function OpportunityToolbar({
  query,
  summary,
  reading,
  hiddenReview,
  barrios,
}: {
  readonly query: OpportunityQuery;
  readonly summary: OpportunitySummary;
  readonly reading: Pick<OpportunityReading, "baseline" | "staleGap">;
  readonly hiddenReview: number;
  readonly barrios: readonly { readonly key: string; readonly name: string }[];
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <SectionNav
          label="Qué se mira"
          current={query.filter.reading}
          items={OPPORTUNITY_READINGS.map((key) => ({
            key,
            label: READING_LABELS[key],
            href: opportunityHref(query, { reading: key }),
          }))}
        />
        <SectionNav
          label="Vista"
          current={query.view}
          items={[
            {
              key: "cards",
              label: "Tarjetas",
              href: opportunityHref(query, { view: "cards" }),
            },
            {
              key: "table",
              label: "Tabla",
              href: opportunityHref(query, { view: "table" }),
            },
            {
              key: "map",
              label: "Mapa",
              href: opportunityHref(query, { view: "map" }),
            },
          ]}
        />
      </div>
      <VerdictTiles summary={summary} query={query} />
      <FocusChips
        summary={summary}
        reading={reading}
        query={query}
        hiddenReview={hiddenReview}
      />
      <Fold
        key={opportunityHref(query)}
        summary={query.view === "cards" ? "Filtrar y ordenar" : "Filtrar"}
        divided={false}
        defaultOpen={hasFilter(query)}
      >
        <OpportunityFilters query={query} barrios={barrios} />
      </Fold>
    </div>
  );
}

/** Comprar para hacer algo y vender, o para tener y alquilar. */
const READING_LABELS: Readonly<Record<OpportunityReadingKind, string>> = {
  business: "Negocios",
  rent: "Renta",
};

const TILE_LABELS: Readonly<Partial<Record<Verdict, string>>> = {
  passes: "Pasan",
};

/**
 * Los veredictos como conteos que filtran (`F13-21`): tocar uno deja sólo
 * esos, tocarlo otra vez lo saca. Cuentan lo que dejan los filtros.
 */
function VerdictTiles({
  summary,
  query,
}: {
  readonly summary: OpportunitySummary;
  readonly query: OpportunityQuery;
}) {
  const rent = query.filter.reading === "rent";
  // En Renta sólo está lo que se puede alquilar: ninguna queda sin cuenta.
  const verdicts = rent
    ? VERDICTS.filter((verdict) => verdict !== "none")
    : VERDICTS;
  return (
    <nav aria-label="Veredictos">
      <ul
        className={cn(
          "grid gap-2",
          rent ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {verdicts.map((verdict) => {
          const { label, icon: Icon, text } = VERDICT_STYLE[verdict];
          const focus: FocusCode = `best_use_${verdict}`;
          const active = query.filter.focus === focus;
          return (
            <li key={verdict}>
              <Link
                href={
                  opportunityHref(query, {
                    focus: active ? null : focus,
                    showAll: false,
                  }) as Route
                }
                aria-current={active ? "true" : undefined}
                scroll={false}
                className={cn(
                  "flex h-full items-center justify-between gap-2 rounded-lg bg-card px-3 py-2.5 ring-1 ring-foreground/10 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50",
                  active && "bg-accent ring-2 ring-ring",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Icon aria-hidden="true" className={cn("size-4", text)} />
                  {TILE_LABELS[verdict] ?? label}
                </span>
                <span className="numeric text-xl font-semibold">
                  {integer.format(summary.verdicts[verdict])}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Lo que se movió, como pastillas que filtran; lo que está en cero no se muestra. */
function FocusChips({
  summary,
  reading,
  query,
  hiddenReview,
}: {
  readonly summary: OpportunitySummary;
  readonly reading: Pick<OpportunityReading, "baseline" | "staleGap">;
  readonly query: OpportunityQuery;
  readonly hiddenReview: number;
}) {
  const chips: readonly {
    readonly focus: FocusCode;
    readonly label: string;
    readonly value: number;
  }[] = [
    {
      focus: "all",
      label: "Todos",
      // El mapa ya abre con todos.
      value:
        query.view === "map"
          ? 0
          : VERDICTS.reduce(
              (total, verdict) => total + summary.verdicts[verdict],
              0,
            ),
    },
    { focus: "price_cut", label: "Bajaron", value: summary.alerts.price_cut },
    { focus: "new", label: "Nuevos", value: summary.alerts.new },
    {
      focus: "since_visit",
      label: "Desde tu visita",
      value: reading.baseline === null ? 0 : summary.sinceVisit,
    },
    {
      focus: "stale",
      label: "Estancados",
      value: reading.staleGap === null ? summary.alerts.stale : 0,
    },
  ];
  const shape = (active: boolean) =>
    cn(
      buttonVariants({ variant: "outline", size: "sm" }),
      "rounded-full",
      active &&
        "border-ring bg-accent text-accent-foreground dark:border-ring dark:bg-accent",
    );
  return (
    <nav aria-label="Focos de la lista">
      <ul className="flex flex-wrap gap-1.5">
        {chips.map(({ focus, label, value }) => {
          const active = query.filter.focus === focus;
          if (value === 0 && !active) return null;
          return (
            <li key={focus}>
              <Link
                href={
                  opportunityHref(query, {
                    focus: active ? null : focus,
                    showAll: false,
                    // «Bajaron» abre por lo último que bajó.
                    ...(focus === "price_cut" ? { sort: null } : {}),
                  }) as Route
                }
                aria-current={active ? "true" : undefined}
                scroll={false}
                className={shape(active)}
              >
                {label}
                <span className="numeric text-muted-foreground">
                  {integer.format(value)}
                </span>
              </Link>
            </li>
          );
        })}
        {query.review || hiddenReview > 0 ? (
          <li>
            <Link
              href={opportunityHref(query, { review: !query.review }) as Route}
              aria-current={query.review ? "true" : undefined}
              scroll={false}
              className={shape(query.review)}
              title={reviewTitle(summary)}
            >
              <ReviewIcon aria-hidden="true" />A revisar
              <span className="numeric text-muted-foreground">
                {integer.format(summary.verdicts.review)}
              </span>
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

/** Cuántos van a «Revisar» por cada motivo, para el `title` de la pastilla. */
function reviewTitle(summary: OpportunitySummary): string {
  return QUALITY_REASONS.filter((reason) => summary.review[reason] > 0)
    .map(
      (reason) =>
        `${REVIEW_REASON_LABELS[reason]}: ${integer.format(summary.review[reason])}`,
    )
    .join(" · ");
}

/** El orden de las tarjetas; la tabla se ordena desde sus encabezados. */
const SORT_LABELS: Readonly<Record<OpportunitySortKey, string>> = {
  margen: "Mejor negocio",
  renta: "Mayor renta",
  precio: "Menor precio",
  m2: "Menor USD/m²",
  parecidos: "Más abajo de los parecidos",
  cierra: "Cierra hasta más",
  baja: "Mayor baja",
  fecha: "Última baja",
  dias: "Más días publicado",
  ubicacion: "Mejor ubicación",
};

/** Detrás de la cifra que manda en la lectura. */
const CARD_SORTS: readonly OpportunitySortKey[] = [
  "precio",
  "m2",
  "parecidos",
  "fecha",
  "baja",
  "dias",
  "ubicacion",
];

const TIER_OPTION_LABELS = {
  high: "Alta",
  mid: "Media",
  low: "Baja",
} as const;

const FIELD =
  "flex flex-col gap-1 text-xs font-medium text-muted-foreground min-w-0";

/** Por GET: la vista queda en la URL, se puede volver a ella y anda sin JavaScript. */
function OpportunityFilters({
  query,
  barrios,
}: {
  readonly query: OpportunityQuery;
  readonly barrios: readonly { readonly key: string; readonly name: string }[];
}) {
  const { filter } = query;
  const sort = effectiveSort(query);
  const current = sortCode(sort);
  const sorts = [leadingSort(filter.reading), ...CARD_SORTS].map((key) => ({
    value: sortCode({ key, direction: SORT_FIRST_DIRECTION[key] }),
    label: SORT_LABELS[key],
  }));
  return (
    // Los controles no están controlados: sin la clave, una navegación del
    // cliente reusa el formulario y muestra un filtro que la URL ya no tiene.
    // `autoComplete="off"` evita que el navegador restaure uno al volver.
    <form
      key={opportunityHref(query)}
      autoComplete="off"
      method="get"
      action={viewPath(query.view)}
      aria-label="Filtros"
      className="grid grid-cols-2 items-end gap-2 md:grid-cols-4 lg:flex lg:flex-wrap"
    >
      {fixedParams(query).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className={cn(FIELD, "lg:w-36")}>
        Tipo
        <NativeSelect name="tipo" defaultValue={filter.propertyType ?? ""}>
          <option value="">Todos</option>
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {PROPERTY_TYPE_LABELS[type]}
            </option>
          ))}
        </NativeSelect>
      </label>
      {filter.reading === "rent" ? null : (
        <label className={cn(FIELD, "lg:w-36")}>
          Negocio
          <NativeSelect name="negocio" defaultValue={filter.business ?? ""}>
            <option value="">El mejor</option>
            {BEST_USE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {DEAL_KIND_LABELS[kind]}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
      <label className={cn(FIELD, "max-md:col-span-2 lg:w-48")}>
        Barrio
        <NativeSelect name="barrio" defaultValue={filter.barrio ?? ""}>
          <option value="">Todos</option>
          {barrios.map((barrio) => (
            <option key={barrio.key} value={barrio.key}>
              {barrio.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className={cn(FIELD, "lg:w-32")}>
        Ubicación
        <NativeSelect
          name="ubicacion"
          defaultValue={
            filter.locationTier === null
              ? ""
              : LOCATION_TIER_CODES[filter.locationTier]
          }
        >
          <option value="">Todas</option>
          {(["high", "mid", "low"] as const).map((tier) => (
            <option key={tier} value={LOCATION_TIER_CODES[tier]}>
              {TIER_OPTION_LABELS[tier]}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className={cn(FIELD, "lg:w-28")}>
        Desde (USD)
        <Input
          name="desde"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.minUsd ?? ""}
          className="numeric"
        />
      </label>
      <label className={cn(FIELD, "lg:w-28")}>
        Hasta (USD)
        <Input
          name="hasta"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.maxUsd ?? ""}
          className="numeric"
        />
      </label>
      {query.view === "cards" ? (
        <label className={cn(FIELD, "max-md:col-span-2 lg:w-52")}>
          Orden
          <NativeSelect name="orden" defaultValue={current}>
            {sorts.some((option) => option.value === current) ? null : (
              <option value={current}>
                {SORT_LABELS[sort.key]}
                {sort.direction === SORT_FIRST_DIRECTION[sort.key]
                  ? ""
                  : " (al revés)"}
              </option>
            )}
            {sorts.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </label>
      ) : null}
      <div className="col-span-2 flex gap-2">
        <button type="submit" className={buttonVariants({ size: "default" })}>
          Aplicar
        </button>
        {hasFilter(query) ? (
          <Link
            href={clearedHref(query) as Route}
            className={buttonVariants({ variant: "outline" })}
          >
            Limpiar
          </Link>
        ) : null}
      </div>
    </form>
  );
}
