"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { BarrioCatalogEntry } from "@/modules/real-estate/application/barrio-neighbors";
import type { DealKind } from "@/modules/real-estate/domain/deals-summary";
import {
  PROPERTY_TYPES,
  type PropertyType,
} from "@/modules/real-estate/domain/listing-capture";
import { PROPERTY_TYPE_LABELS } from "@/modules/real-estate/domain/listing-view";
import {
  THESIS_MAX_BARRIOS,
  THESIS_NAME_MAX_LENGTH,
  type ThesisDefinition,
} from "@/modules/real-estate/domain/real-estate-thesis";

import { saveThesis, type ThesisSaveResult } from "../actions";
import { DEAL_KIND_LABELS } from "./portfolio-labels";

const RESULT_COPY: Readonly<Record<ThesisSaveResult, string | null>> = {
  recorded: null,
  unchanged: "Sin cambios",
  invalid: "Revisá nombre, barrios, tipos y rango",
  unknown_barrio: "Un barrio no está en la capa municipal",
  unknown_thesis: "La tesis ya no existe",
  unavailable: "No se guardó",
};

const usdInput = (value: number | null) => (value === null ? "" : `${value}`);
const usdValue = (text: string): number | null | "invalid" => {
  const trimmed = text.trim().replace(/\./gu, "");
  if (trimmed === "") return null;
  return /^\d{1,9}$/u.test(trimmed) && Number(trimmed) > 0
    ? Number(trimmed)
    : "invalid";
};

/**
 * Crear o editar una tesis (`F13-17`). Cada guardado es una revisión nueva;
 * archivar también. Los barrios se eligen de la capa municipal.
 */
export function ThesisEditor({
  thesisId,
  initial,
  catalog,
  onDone,
}: {
  readonly thesisId: string | null;
  readonly initial: ThesisDefinition;
  readonly catalog: readonly BarrioCatalogEntry[];
  readonly onDone?: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ThesisSaveResult | null>(null);
  const [name, setName] = useState(initial.name);
  const [dealKind, setDealKind] = useState<DealKind>(initial.dealKind);
  const [barrios, setBarrios] = useState<readonly string[]>(initial.barrios);
  const [barrioText, setBarrioText] = useState("");
  const [includeNeighbors, setIncludeNeighbors] = useState(
    initial.includeNeighbors,
  );
  const [types, setTypes] = useState<readonly PropertyType[]>(
    initial.propertyTypes,
  );
  const [priceMin, setPriceMin] = useState(usdInput(initial.priceMinUsd));
  const [priceMax, setPriceMax] = useState(usdInput(initial.priceMaxUsd));
  const [almost, setAlmost] = useState(
    `${Math.round(initial.almostWithin * 100)}`,
  );

  const nameOf = new Map(catalog.map((entry) => [entry.barrioKey, entry.name]));
  const keyOf = (text: string) => {
    const wanted = text.trim().toLocaleLowerCase("es");
    return (
      catalog.find(
        (entry) =>
          entry.name.toLocaleLowerCase("es") === wanted ||
          entry.barrioKey === wanted,
      )?.barrioKey ?? null
    );
  };
  const typedKey = keyOf(barrioText);

  const addBarrio = () => {
    if (typedKey === null || barrios.includes(typedKey)) return;
    setBarrios([...barrios, typedKey]);
    setBarrioText("");
  };

  const submit = (archived: boolean) => {
    const min = usdValue(priceMin);
    const max = usdValue(priceMax);
    const within = Number(almost);
    if (min === "invalid" || max === "invalid" || !Number.isFinite(within)) {
      setResult("invalid");
      return;
    }
    startTransition(async () => {
      const next = await saveThesis({
        thesisId,
        name,
        dealKind,
        barrios,
        includeNeighbors,
        propertyTypes: types,
        priceMinUsd: min,
        priceMaxUsd: max,
        almostWithin: within / 100,
        archived,
      });
      setResult(next);
      if (next === "recorded") {
        onDone?.();
        router.refresh();
      }
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-name`} className="text-xs font-medium">
            Nombre
          </label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={THESIS_NAME_MAX_LENGTH}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium" id={`${id}-kind`}>
            Caso
          </span>
          <Segmented
            label="Caso de la tesis"
            value={dealKind}
            options={(["livein", "flip", "develop"] as const).map((value) => ({
              value,
              label: DEAL_KIND_LABELS[value],
            }))}
            onChange={setDealKind}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-xs font-medium">Barrios</legend>
        {barrios.length === 0 ? null : (
          <ul className="flex flex-wrap gap-1.5" aria-label="Barrios elegidos">
            {barrios.map((key) => (
              <li
                key={key}
                className="flex h-7 items-center gap-1 rounded-md border bg-muted/50 pl-2 text-sm"
              >
                {nameOf.get(key) ?? key}
                <button
                  type="button"
                  aria-label={`Quitar ${nameOf.get(key) ?? key}`}
                  onClick={() =>
                    setBarrios(barrios.filter((barrio) => barrio !== key))
                  }
                  className="grid size-7 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-barrio`} className="sr-only">
            Agregar barrio
          </label>
          <Input
            id={`${id}-barrio`}
            list={`${id}-barrios`}
            value={barrioText}
            placeholder="Agregar barrio"
            onChange={(event) => setBarrioText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addBarrio();
              }
            }}
            className="w-64"
            disabled={barrios.length >= THESIS_MAX_BARRIOS}
          />
          <datalist id={`${id}-barrios`}>
            {catalog.map((entry) => (
              <option key={entry.barrioKey} value={entry.name} />
            ))}
          </datalist>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={typedKey === null || barrios.includes(typedKey)}
            onClick={addBarrio}
          >
            <Plus aria-hidden="true" />
            Agregar
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeNeighbors}
              onChange={(event) => setIncludeNeighbors(event.target.checked)}
              className="size-4 accent-primary"
            />
            Con los barrios que los tocan
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-medium">Tipos</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {PROPERTY_TYPES.map((type) => (
            <label key={type} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={types.includes(type)}
                onChange={(event) =>
                  setTypes(
                    event.target.checked
                      ? [...types, type]
                      : types.filter((value) => value !== type),
                  )
                }
                className="size-4 accent-primary"
              />
              {PROPERTY_TYPE_LABELS[type]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-min`} className="text-xs font-medium">
            Desde, USD
          </label>
          <Input
            id={`${id}-min`}
            inputMode="numeric"
            value={priceMin}
            placeholder="Sin mínimo"
            onChange={(event) => setPriceMin(event.target.value)}
            className="numeric w-36"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-max`} className="text-xs font-medium">
            Hasta, USD
          </label>
          <Input
            id={`${id}-max`}
            inputMode="numeric"
            value={priceMax}
            placeholder="Sin máximo"
            onChange={(event) => setPriceMax(event.target.value)}
            className="numeric w-36"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-almost`} className="text-xs font-medium">
            Casi pasa hasta, % de baja
          </label>
          <Input
            id={`${id}-almost`}
            type="number"
            min={1}
            max={50}
            step={1}
            value={almost}
            onChange={(event) => setAlmost(event.target.value)}
            className="numeric w-28"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          size="sm"
          disabled={pending || barrios.length === 0 || types.length === 0}
        >
          {thesisId === null ? "Crear tesis" : "Guardar"}
        </Button>
        {thesisId === null ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => submit(true)}
          >
            Archivar
          </Button>
        )}
        <span
          role="status"
          className={cn(
            "text-xs",
            result === "unchanged" ? "text-muted-foreground" : "text-negative",
          )}
        >
          {result === null ? null : RESULT_COPY[result]}
        </span>
      </div>
    </form>
  );
}
