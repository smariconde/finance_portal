import type { Route } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  BARRIO_PRICE_STEPS,
  type BarrioPriceType,
} from "@/modules/real-estate/domain/barrio-prices";
import type { MultiPolygon } from "@/modules/real-estate/domain/geo-geometry";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export type BarrioLayerKind = BarrioPriceType | "none";

export const BARRIO_LAYERS: readonly {
  readonly value: BarrioLayerKind;
  readonly label: string;
}[] = [
  { value: "house", label: "Casa" },
  { value: "apartment", label: "Departamento" },
  { value: "land", label: "Tierra" },
  { value: "none", label: "Sin color" },
];

/** Qué dice el color de cada capa. */
const LAYER_MEANING: Readonly<Record<BarrioPriceType, string>> = {
  house: "Lo que se pide por la misma casa: 120 m² en un lote de 300",
  apartment: "Lo que se pide por el mismo departamento: 2 ambientes, 50 m²",
  land: "Valor del m² de tierra según la Provincia",
};

export type MapBarrioValue = {
  readonly value: number;
  /** 1 es el más caro. */
  readonly rank: number;
  readonly step: number;
  readonly own: number;
  readonly borrowed: boolean;
};

/** Un barrio ya leído por el servidor, con su dibujo. */
export type MapBarrio = {
  readonly key: string;
  readonly name: string;
  /** La vista filtrada por el barrio; `null` si no tiene avisos. */
  readonly href: string | null;
  readonly geometry: MultiPolygon;
  readonly values: Readonly<Partial<Record<BarrioPriceType, MapBarrioValue>>>;
};

export function barrioValueText(kind: BarrioPriceType, value: number): string {
  const rounded = integer.format(Math.round(value / 1000) * 1000);
  return kind === "land" ? `$ ${rounded} por m²` : `USD ${rounded}`;
}

/** Cuántos barrios tienen valor en una capa. */
export function rankedCount(
  barrios: readonly MapBarrio[],
  kind: BarrioPriceType,
): number {
  return barrioRows(barrios, kind).length;
}

/** Los barrios con valor, del más caro al más barato; uno por clave. */
function barrioRows(barrios: readonly MapBarrio[], kind: BarrioPriceType) {
  return [...new Map(barrios.map((barrio) => [barrio.key, barrio])).values()]
    .flatMap((barrio) => {
      const value = barrio.values[kind];
      return value === undefined ? [] : [{ barrio, value }];
    })
    .sort((a, b) => a.value.rank - b.value.rank);
}

/** «puesto 12 de 315 · USD 145.000». */
export function barrioStanding(
  barrio: MapBarrio,
  kind: BarrioPriceType,
  total: number,
): string | null {
  const value = barrio.values[kind];
  return value === undefined
    ? null
    : `puesto ${integer.format(value.rank)} de ${integer.format(total)} · ${barrioValueText(kind, value.value)}`;
}

function basisText(kind: BarrioPriceType, value: MapBarrioValue): string {
  const noun = kind === "land" ? "punto" : "aviso";
  const own = `${integer.format(value.own)} ${noun}${value.own === 1 ? "" : "s"} propio${value.own === 1 ? "" : "s"}`;
  return value.borrowed ? `${own}: sale de los barrios de al lado` : own;
}

/** La fuerza de cada tono, del más barato al más caro. */
export const BARRIO_STEP_WEIGHTS = [0.16, 0.36, 0.56, 0.78, 1] as const;

/** Qué quiere decir el color, con los extremos escritos. */
export function BarrioRamp({
  barrios,
  kind,
}: {
  readonly barrios: readonly MapBarrio[];
  readonly kind: BarrioPriceType;
}) {
  const rows = barrioRows(barrios, kind);
  if (rows.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        Todavía no hay avisos para comparar barrios.
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <p>{LAYER_MEANING[kind]}</p>
      <div className="numeric flex items-center gap-2">
        <span>{barrioValueText(kind, rows.at(-1)!.value.value)}</span>
        <span aria-hidden="true" className="flex">
          {BARRIO_STEP_WEIGHTS.slice(0, BARRIO_PRICE_STEPS).map((weight) => (
            <span
              key={weight}
              className="h-3 w-6"
              style={{
                background: `color-mix(in oklab, var(--chart-1) ${weight * 100}%, var(--background))`,
              }}
            />
          ))}
        </span>
        <span>{barrioValueText(kind, rows[0].value.value)}</span>
      </div>
      {rows.some(({ value }) => value.borrowed) ? (
        <p className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-3 w-6"
            style={{
              background:
                "repeating-linear-gradient(135deg, color-mix(in oklab, var(--chart-1) 50%, var(--background)) 0 3px, var(--background) 3px 5px)",
            }}
          />
          Rayado: estimado por los de al lado
        </p>
      ) : null}
    </div>
  );
}

const sentence = (text: string | null) =>
  text === null ? null : text.charAt(0).toUpperCase() + text.slice(1);

/** El barrio elegido: su lugar en cada capa y el camino a sus avisos. */
export function BarrioPanel({
  barrio,
  barrios,
  onClose,
}: {
  readonly barrio: MapBarrio;
  readonly barrios: readonly MapBarrio[];
  readonly onClose: () => void;
}) {
  const kinds = ["house", "apartment", "land"] as const;
  return (
    <>
      <p className="font-medium">{barrio.name}</p>
      <dl className="flex flex-col gap-2">
        {kinds.map((kind) => {
          const value = barrio.values[kind];
          return (
            <div key={kind}>
              <dt className="text-xs text-muted-foreground">
                {BARRIO_LAYERS.find((layer) => layer.value === kind)!.label}
              </dt>
              <dd className="numeric">
                {sentence(
                  barrioStanding(barrio, kind, rankedCount(barrios, kind)),
                ) ?? "Pocos avisos para saberlo"}
                {value === undefined ? null : (
                  <span className="block text-xs text-muted-foreground">
                    {basisText(kind, value)}
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="flex gap-2">
        {barrio.href === null ? null : (
          <Link
            href={barrio.href as Route}
            scroll={false}
            className={buttonVariants({ size: "sm" })}
          >
            Sólo este barrio
          </Link>
        )}
        <button
          type="button"
          onClick={onClose}
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          Soltar
        </button>
      </div>
    </>
  );
}

/** Lo mismo que dice el color, para leerlo sin el mapa. */
export function BarrioTable({
  barrios,
  kind,
  selected,
  onSelect,
}: {
  readonly barrios: readonly MapBarrio[];
  readonly kind: BarrioPriceType;
  readonly selected: string | null;
  readonly onSelect: (key: string) => void;
}) {
  const rows = barrioRows(barrios, kind);
  return (
    <details className="rounded-lg border lg:col-span-2">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
        Barrios, del más caro al más barato ({integer.format(rows.length)})
      </summary>
      <div className="max-h-[28rem] overflow-auto border-t">
        <table className="w-full text-sm">
          <caption className="sr-only">{LAYER_MEANING[kind]}</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                Puesto
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                Barrio
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                Valor
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                De dónde sale
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ barrio, value }) => (
              <tr
                key={barrio.key}
                className={cn(
                  "border-t",
                  barrio.key === selected && "bg-accent",
                )}
              >
                <td className="numeric px-4 py-1.5">{value.rank}</td>
                <td className="px-4 py-1.5">
                  <button
                    type="button"
                    aria-pressed={barrio.key === selected}
                    onClick={() => onSelect(barrio.key)}
                    className="min-h-6 text-left font-medium underline-offset-4 hover:underline"
                  >
                    {barrio.name}
                  </button>
                </td>
                <td className="numeric px-4 py-1.5 text-right whitespace-nowrap">
                  {barrioValueText(kind, value.value)}
                </td>
                <td className="numeric px-4 py-1.5 text-muted-foreground">
                  {basisText(kind, value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
