import { X } from "lucide-react";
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
import {
  PROPERTY_TYPES,
  type RealEstatePortal,
} from "@/modules/real-estate/domain/listing-capture";
import { QUALITY_REASONS } from "@/modules/real-estate/domain/listing-quality";
import {
  PORTAL_LABELS,
  PROPERTY_TYPE_LABELS,
} from "@/modules/real-estate/domain/listing-view";
import {
  clearedHref,
  effectiveSort,
  fixedParams,
  hasFormFilter,
  leadingSort,
  LOCATION_TIER_CODES,
  MAX_BARRIOS,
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

import { PortalIcon } from "./portal-marks";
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
  portals,
}: {
  readonly query: OpportunityQuery;
  readonly summary: OpportunitySummary;
  /** Los portales que tienen avisos; con uno solo no hay qué elegir. */
  readonly portals: readonly RealEstatePortal[];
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
      <QuickFilters query={query} portals={portals} />
      <ActiveFilters query={query} barrios={barrios} />
      <Fold
        key={opportunityHref(query)}
        summary={query.view === "cards" ? "Más filtros y orden" : "Más filtros"}
        divided={false}
        defaultOpen={hasFormFilter(query)}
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

const chipClass = (active: boolean) =>
  cn(
    buttonVariants({ variant: "outline", size: "sm" }),
    "rounded-full",
    active &&
      "border-ring bg-accent text-accent-foreground dark:border-ring dark:bg-accent",
  );

/** Tipo y portal, a un toque; se combinan con todo lo demás. */
function QuickFilters({
  query,
  portals,
}: {
  readonly query: OpportunityQuery;
  readonly portals: readonly RealEstatePortal[];
}) {
  const { propertyType, portal } = query.filter;
  const types = [null, ...PROPERTY_TYPES];
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-3">
      <nav aria-label="Tipo de inmueble">
        <ul className="flex flex-wrap gap-1.5">
          {types.map((type) => (
            <li key={type ?? "all"}>
              <Link
                href={
                  opportunityHref(query, {
                    filter: { propertyType: type },
                    showAll: false,
                  }) as Route
                }
                aria-current={propertyType === type ? "true" : undefined}
                scroll={false}
                className={chipClass(propertyType === type)}
              >
                {type === null ? "Todo tipo" : PROPERTY_TYPE_LABELS[type]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {portals.length < 2 && portal === null ? null : (
        <nav aria-label="Portal">
          <ul className="flex flex-wrap gap-1.5">
            {[null, ...portals].map((option) => (
              <li key={option ?? "all"}>
                <Link
                  href={
                    opportunityHref(query, {
                      filter: { portal: option },
                      showAll: false,
                    }) as Route
                  }
                  aria-current={portal === option ? "true" : undefined}
                  scroll={false}
                  className={chipClass(portal === option)}
                >
                  {option === null ? (
                    "Todo portal"
                  ) : (
                    <>
                      <PortalIcon portal={option} decorative />
                      {PORTAL_LABELS[option]}
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

const rangeLabel = (
  min: number | null,
  max: number | null,
  format: (value: string) => string,
): string =>
  min !== null && max !== null
    ? format(`${integer.format(min)}–${integer.format(max)}`)
    : min !== null
      ? `Desde ${format(integer.format(min))}`
      : `Hasta ${format(integer.format(max ?? 0))}`;

/** Lo elegido en el formulario, cada cosa con su cruz. */
function ActiveFilters({
  query,
  barrios,
}: {
  readonly query: OpportunityQuery;
  readonly barrios: readonly { readonly key: string; readonly name: string }[];
}) {
  const { filter } = query;
  const nameOf = new Map(barrios.map(({ key, name }) => [key, name]));
  type Change = NonNullable<
    NonNullable<Parameters<typeof opportunityHref>[1]>["filter"]
  >;
  const tags: { readonly label: string; readonly without: Change }[] = [];
  if (filter.ownerDirect)
    tags.push({ label: "Dueño directo", without: { ownerDirect: false } });
  if (filter.business !== null)
    tags.push({
      label: DEAL_KIND_LABELS[filter.business],
      without: { business: null },
    });
  for (const barrio of filter.barrios)
    tags.push({
      label: nameOf.get(barrio) ?? barrio,
      without: { barrios: filter.barrios.filter((key) => key !== barrio) },
    });
  if (filter.locationTier !== null)
    tags.push({
      label: `Ubicación ${TIER_OPTION_LABELS[filter.locationTier].toLowerCase()}`,
      without: { locationTier: null },
    });
  if (filter.minBedrooms !== null)
    tags.push({
      label: `${filter.minBedrooms}+ dormitorios`,
      without: { minBedrooms: null },
    });
  if (filter.minAreaM2 !== null || filter.maxAreaM2 !== null)
    tags.push({
      label: rangeLabel(
        filter.minAreaM2,
        filter.maxAreaM2,
        (value) => `${value} m²`,
      ),
      without: { minAreaM2: null, maxAreaM2: null },
    });
  if (filter.minUsd !== null || filter.maxUsd !== null)
    tags.push({
      label: rangeLabel(
        filter.minUsd,
        filter.maxUsd,
        (value) => `USD ${value}`,
      ),
      without: { minUsd: null, maxUsd: null },
    });
  if (tags.length === 0) return null;
  return (
    <nav aria-label="Filtros puestos">
      <ul className="flex flex-wrap items-center gap-1.5">
        {tags.map(({ label, without }) => (
          <li key={label}>
            <Link
              href={
                opportunityHref(query, {
                  filter: without,
                  showAll: false,
                }) as Route
              }
              scroll={false}
              className={cn(
                buttonVariants({ variant: "secondary", size: "sm" }),
                "numeric",
              )}
            >
              <span className="sr-only">Quitar </span>
              {label}
              <X aria-hidden="true" />
            </Link>
          </li>
        ))}
        <li>
          <Link
            href={clearedHref(query) as Route}
            scroll={false}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Limpiar todo
          </Link>
        </li>
      </ul>
    </nav>
  );
}

const RECENT_FOCI: ReadonlySet<FocusCode> = new Set([
  "attention",
  "passing",
  "price_cut",
  "appeared",
]);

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
    {
      focus: "attention",
      label: "Novedades",
      value: summary.attention,
    },
    {
      focus: "passing",
      label: "Empezaron a pasar",
      value: summary.recent.passing,
    },
    {
      focus: "price_cut",
      label: "Bajaron",
      value: summary.recent.price_cut,
    },
    {
      focus: "appeared",
      label: "Aparecieron",
      value: summary.recent.appeared,
    },
    {
      focus: "since_visit",
      label: "Desde tu visita",
      // Se entra desde «Hoy»: acá sólo se muestra elegido.
      value: 0,
    },
    {
      focus: "stale",
      label: "Estancados",
      value: reading.staleGap === null ? summary.stale : 0,
    },
    {
      focus: "detail_pending",
      label: "Falta la ficha",
      value: summary.detailPending,
    },
  ];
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
                    // Las novedades abren por lo último.
                    ...(RECENT_FOCI.has(focus) ? { sort: null } : {}),
                  }) as Route
                }
                aria-current={active ? "true" : undefined}
                scroll={false}
                className={chipClass(active)}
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
              className={chipClass(query.review)}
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
  novedad: "Lo más reciente",
};

/** Detrás de la cifra que manda en la lectura. */
const CARD_SORTS: readonly OpportunitySortKey[] = [
  "novedad",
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
        <input
          key={`${name}-${value}`}
          type="hidden"
          name={name}
          value={value}
        />
      ))}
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
        {filter.barrios.length === 0 ? "Barrio" : "Sumar un barrio"}
        <NativeSelect
          name="barrio"
          defaultValue=""
          disabled={filter.barrios.length >= MAX_BARRIOS}
        >
          <option value="">
            {filter.barrios.length === 0 ? "Todos" : "Ninguno más"}
          </option>
          {barrios
            .filter(({ key }) => !filter.barrios.includes(key))
            .map((barrio) => (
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
      <label className={cn(FIELD, "lg:w-32")}>
        Dormitorios
        <NativeSelect
          name="dormitorios"
          defaultValue={filter.minBedrooms ?? ""}
        >
          <option value="">Todos</option>
          {[
            ...new Set([
              1,
              2,
              3,
              4,
              ...((filter.minBedrooms ?? 0) > 4 ? [filter.minBedrooms!] : []),
            ]),
          ].map((count) => (
            <option key={count} value={count}>
              {count} o más
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className={cn(FIELD, "lg:w-32")}>
        Vende
        <NativeSelect name="dueno" defaultValue={filter.ownerDirect ? "1" : ""}>
          <option value="">Cualquiera</option>
          <option value="1">Su dueño</option>
        </NativeSelect>
      </label>
      <label className={cn(FIELD, "lg:w-24")}>
        Desde (m²)
        <Input
          name="m2desde"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.minAreaM2 ?? ""}
          className="numeric"
        />
      </label>
      <label className={cn(FIELD, "lg:w-24")}>
        Hasta (m²)
        <Input
          name="m2hasta"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.maxAreaM2 ?? ""}
          className="numeric"
        />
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
      </div>
    </form>
  );
}
