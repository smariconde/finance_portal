import type { Route } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import {
  VERDICTS,
  type Verdict,
} from "@/modules/real-estate/domain/best-use-verdict";
import { PROPERTY_TYPES } from "@/modules/real-estate/domain/listing-capture";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  opportunityHref,
  type OpportunityPath,
  type FocusCode,
  type OpportunityQuery,
} from "@/modules/real-estate/domain/opportunity-query";
import type {
  OpportunityReading,
  OpportunitySummary,
} from "@/modules/real-estate/domain/opportunity-ranking";

import { VERDICT_STYLE } from "./verdict-card";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * Los veredictos como conteos que filtran (`F13-21`): tocar uno deja sólo
 * esos, tocarlo otra vez lo saca. Son del tipo, barrio y precio elegidos.
 */
export function VerdictTiles({
  summary,
  query,
}: {
  readonly summary: OpportunitySummary;
  readonly query: OpportunityQuery;
}) {
  return (
    <nav aria-label="Veredictos">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {VERDICTS.map((verdict) => {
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

const TILE_LABELS: Readonly<Partial<Record<Verdict, string>>> = {
  passes: "Pasan",
};

/** Lo que se movió, como pastillas que filtran; lo que está en cero no se muestra. */
export function FocusChips({
  summary,
  reading,
  query,
  hiddenFarBelow,
}: {
  readonly summary: OpportunitySummary;
  readonly reading: OpportunityReading;
  readonly query: OpportunityQuery;
  readonly hiddenFarBelow: number;
}) {
  const chips: readonly {
    readonly focus: FocusCode;
    readonly label: string;
    readonly value: number;
  }[] = [
    {
      focus: "since_visit",
      label: "Desde tu visita",
      value: reading.baseline === null ? 0 : summary.sinceVisit,
    },
    { focus: "price_cut", label: "Bajaron", value: summary.alerts.price_cut },
    {
      focus: "new_below_p25",
      label: "Nuevos bajo p25",
      value: summary.alerts.new_below_p25,
    },
    { focus: "below_p25", label: "Bajo p25", value: summary.belowP25 },
    {
      focus: "stale",
      label: "Estancados",
      value: reading.staleGap === null ? summary.alerts.stale : 0,
    },
    { focus: "relist", label: "Republicados", value: summary.alerts.relist },
  ];
  const shape = (active: boolean) =>
    cn(
      buttonVariants({ variant: "outline", size: "sm" }),
      "rounded-full",
      active && "border-ring bg-accent text-accent-foreground",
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
        {query.review || hiddenFarBelow > 0 ? (
          <li>
            <Link
              href={opportunityHref(query, { review: !query.review }) as Route}
              aria-current={query.review ? "true" : undefined}
              scroll={false}
              className={shape(query.review)}
            >
              Precios a revisar
              {query.review ? null : (
                <span className="numeric text-muted-foreground">
                  {integer.format(hiddenFarBelow)}
                </span>
              )}
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

/**
 * Tipo, barrio y precio, por GET: la vista queda en la URL y se puede volver
 * a ella. Sin JavaScript también funciona.
 */
function clearHref(
  path: OpportunityPath,
  focus: FocusCode | null,
  keep: Readonly<Record<string, string>>,
): string {
  const search = new URLSearchParams(keep);
  if (focus !== null) search.set("foco", focus);
  const text = search.toString();
  return text === "" ? path : `${path}?${text}`;
}

export function OpportunityFilters({
  query,
  barrios,
  path = "/inmuebles",
  keep = {},
}: {
  readonly query: OpportunityQuery;
  /** Parámetros de la vista que el filtro no toca (el caso de `/inmuebles/casos`). */
  readonly keep?: Readonly<Record<string, string>>;
  /** La vista que recibe el formulario: la lista o el mapa. */
  readonly path?: OpportunityPath;
  readonly barrios: readonly { readonly key: string; readonly name: string }[];
}) {
  const { filter } = query;
  const active =
    filter.propertyType !== null ||
    filter.barrio !== null ||
    filter.minUsd !== null ||
    filter.maxUsd !== null;
  return (
    // Los controles no están controlados: sin la clave, una navegación del
    // cliente reusa el formulario y muestra un filtro que la URL ya no tiene.
    // `autoComplete="off"` evita que el navegador restaure uno al volver.
    <form
      key={`${opportunityHref(query, {}, path)}|${new URLSearchParams(keep).toString()}`}
      autoComplete="off"
      method="get"
      action={path}
      aria-label="Filtros"
      className="grid grid-cols-2 items-end gap-2 md:flex md:flex-wrap"
    >
      {filter.focus !== null ? (
        <input type="hidden" name="foco" value={filter.focus} />
      ) : null}
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground md:w-40">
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
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground md:w-52">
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
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground md:w-32">
        Desde (USD)
        <Input
          name="desde"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.minUsd ?? ""}
          className="numeric"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground md:w-32">
        Hasta (USD)
        <Input
          name="hasta"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={filter.maxUsd ?? ""}
          className="numeric"
        />
      </label>
      <div className="col-span-2 flex gap-2">
        <button type="submit" className={buttonVariants({ size: "default" })}>
          Filtrar
        </button>
        {active ? (
          <Link
            href={clearHref(path, filter.focus, keep) as Route}
            className={buttonVariants({ variant: "outline" })}
          >
            Limpiar
          </Link>
        ) : null}
      </div>
    </form>
  );
}
