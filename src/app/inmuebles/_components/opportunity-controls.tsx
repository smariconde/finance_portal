import type { Route } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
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

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

type Tile = {
  readonly focus: FocusCode;
  readonly label: string;
  /** `null` cuando la cifra no se puede decidir todavía. */
  readonly value: number | null;
  readonly detail: string;
};

/**
 * Lo que cambió y dónde mirar, como conteos que filtran la lista. Cada ficha
 * es un enlace: tocarla deja la lista en ese foco y tocarla otra vez lo
 * saca. Los conteos son del tipo, barrio y precio elegidos.
 */
export function OpportunitySummaryTiles({
  summary,
  reading,
  query,
}: {
  readonly summary: OpportunitySummary;
  readonly reading: OpportunityReading;
  readonly query: OpportunityQuery;
}) {
  const tiles: readonly Tile[] = [
    {
      focus: "best_use_passes",
      label: "Pasan",
      value: summary.bestUsePasses,
      detail: "flip o desarrollo al p50",
    },
    {
      focus: "since_visit",
      label: "Desde tu visita",
      value: reading.baseline === null ? null : summary.sinceVisit,
      detail:
        reading.baseline === null
          ? "primera visita: nada que comparar"
          : "nuevos o con baja",
    },
    {
      focus: "below_p25",
      label: "Debajo del p25",
      value: summary.belowP25,
      detail: "de su banda",
    },
    {
      focus: "new_below_p25",
      label: "Nuevos bajo p25",
      value: summary.alerts.new_below_p25,
      detail: "vistos en 7 días",
    },
    {
      focus: "price_cut",
      label: "Con bajas",
      value: summary.alerts.price_cut,
      detail: "de precio",
    },
    {
      focus: "stale",
      label: "Estancados",
      value: reading.staleGap === null ? summary.alerts.stale : null,
      detail:
        reading.staleGap === "coverage_too_short"
          ? "pide 60 días de barrido"
          : reading.staleGap === "segment_too_small"
            ? "pide 30 por tipo"
            : "arriba del p75 de días",
    },
    {
      focus: "relist",
      label: "Republicados",
      value: summary.alerts.relist,
      detail: "misma agencia",
    },
  ];

  return (
    <nav aria-label="Focos de la lista">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {tiles.map((tile) => {
          const active = query.filter.focus === tile.focus;
          const disabled = tile.value === null;
          const body = (
            <>
              <span className="text-xs font-medium text-muted-foreground">
                {tile.label}
              </span>
              <span className="numeric text-xl font-semibold">
                {tile.value === null ? "—" : integer.format(tile.value)}
              </span>
              <span className="text-xs text-muted-foreground">
                {tile.detail}
              </span>
            </>
          );
          const shape =
            "flex h-full flex-col gap-0.5 rounded-lg px-3 py-2 ring-1 ring-foreground/10";
          return (
            <li key={tile.focus}>
              {disabled ? (
                <div className={cn(shape, "bg-muted/40")}>{body}</div>
              ) : (
                <Link
                  href={
                    opportunityHref(query, {
                      focus: active ? null : tile.focus,
                      showAll: false,
                    }) as Route
                  }
                  aria-current={active ? "true" : undefined}
                  scroll={false}
                  className={cn(
                    shape,
                    "bg-card transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50",
                    active && "bg-accent text-accent-foreground ring-ring",
                  )}
                >
                  {body}
                </Link>
              )}
            </li>
          );
        })}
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
