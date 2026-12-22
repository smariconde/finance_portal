"use client";

import { Bookmark, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Segmented } from "@/app/_components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import {
  REMODEL_SCOPES,
  type RemodelScope,
} from "@/modules/real-estate/domain/deal-parameters";
import {
  HUMIDITY_LEVELS,
  INSTALLATION_LEVELS,
  NOISE_LEVELS,
  ORIENTATIONS,
  PORTFOLIO_STAGES,
  STRUCTURE_LEVELS,
  VISIT_NOTES_MAX_LENGTH,
  type PortfolioStage,
} from "@/modules/real-estate/domain/listing-portfolio";

import { recordPortfolioEntry, type PortfolioEntryResult } from "../actions";
import {
  HUMIDITY_LABELS,
  INSTALLATION_LABELS,
  NOISE_LABELS,
  ORIENTATION_LABELS,
  SCOPE_LABELS,
  STAGE_LABELS,
  STRUCTURE_LABELS,
} from "./portfolio-labels";

const RESULT_COPY: Partial<Record<PortfolioEntryResult, string>> = {
  unchanged: "Sin cambios",
  future_date: "La fecha es posterior a hoy",
  unknown_listing: "No se guardó",
  unavailable: "No se guardó",
};

export function useEntry() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<PortfolioEntryResult | null>(null);
  const send = (input: Record<string, unknown>, onRecorded?: () => void) =>
    startTransition(async () => {
      const next = await recordPortfolioEntry(input);
      setResult(next);
      if (next === "recorded") {
        onRecorded?.();
        router.refresh();
      }
    });
  return { pending, result, send };
}

export function EntryStatus({
  result,
}: {
  readonly result: PortfolioEntryResult | null;
}) {
  const copy = result === null ? null : (RESULT_COPY[result] ?? null);
  return (
    <span
      role="status"
      className={cn(
        "text-xs",
        result === "unchanged" ? "text-muted-foreground" : "text-negative",
      )}
    >
      {copy}
    </span>
  );
}

/** Seguir el aviso, o moverlo de etapa una vez en la cartera. */
export function StageChooser({
  listing,
  stage,
}: {
  readonly listing: string;
  readonly stage: PortfolioStage | null;
}) {
  const { pending, result, send } = useEntry();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {stage === null ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => send({ kind: "stage", listing, stage: "following" })}
        >
          <Bookmark aria-hidden="true" />
          Seguir
        </Button>
      ) : (
        <Segmented
          label="Etapa en la cartera"
          value={stage}
          options={PORTFOLIO_STAGES.map((value) => ({
            value,
            label: STAGE_LABELS[value],
            disabled: pending,
          }))}
          onChange={(next) => send({ kind: "stage", listing, stage: next })}
        />
      )}
      <EntryStatus result={result} />
    </div>
  );
}

function Choice<T extends string>({
  id,
  label,
  values,
  labels,
  value,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly values: readonly T[];
  readonly labels: Readonly<Record<T, string>>;
  readonly value: T | "";
  readonly onChange: (value: T | "") => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium">
        {label}
      </label>
      <NativeSelect
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          onChange(
            (values as readonly string[]).includes(next) ? (next as T) : "",
          );
        }}
      >
        <option value="">No lo miré</option>
        {values.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Una visita como la anota el owner: cada rubro es «no lo miré» hasta que lo elige. */
export function VisitForm({
  listing,
  today,
}: {
  readonly listing: string;
  readonly today: string;
}) {
  const id = useId();
  const { pending, result, send } = useEntry();
  const [visitedOn, setVisitedOn] = useState(today);
  const [humidity, setHumidity] = useState<
    (typeof HUMIDITY_LEVELS)[number] | ""
  >("");
  const [structure, setStructure] = useState<
    (typeof STRUCTURE_LEVELS)[number] | ""
  >("");
  const [installations, setInstallations] = useState<
    (typeof INSTALLATION_LEVELS)[number] | ""
  >("");
  const [orientation, setOrientation] = useState<
    (typeof ORIENTATIONS)[number] | ""
  >("");
  const [noise, setNoise] = useState<(typeof NOISE_LEVELS)[number] | "">("");
  const [scope, setScope] = useState<RemodelScope | "">("");
  const [notes, setNotes] = useState("");
  const orNull = <T extends string>(value: T | "") =>
    value === "" ? null : value;

  return (
    <form
      aria-label="Anotar una visita"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        send(
          {
            kind: "visit",
            listing,
            visitedOn,
            humidity: orNull(humidity),
            structure: orNull(structure),
            installations: orNull(installations),
            orientation: orNull(orientation),
            noise: orNull(noise),
            chosenScope: orNull(scope),
            notes,
          },
          () => setNotes(""),
        );
      }}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-date`} className="text-xs font-medium">
          Fecha
        </label>
        <Input
          id={`${id}-date`}
          type="date"
          required
          max={today}
          value={visitedOn}
          onChange={(event) => setVisitedOn(event.target.value)}
          className="numeric"
        />
      </div>
      <Choice
        id={`${id}-humidity`}
        label="Humedad"
        values={HUMIDITY_LEVELS}
        labels={HUMIDITY_LABELS}
        value={humidity}
        onChange={setHumidity}
      />
      <Choice
        id={`${id}-structure`}
        label="Estructura"
        values={STRUCTURE_LEVELS}
        labels={STRUCTURE_LABELS}
        value={structure}
        onChange={setStructure}
      />
      <Choice
        id={`${id}-installations`}
        label="Instalaciones"
        values={INSTALLATION_LEVELS}
        labels={INSTALLATION_LABELS}
        value={installations}
        onChange={setInstallations}
      />
      <Choice
        id={`${id}-orientation`}
        label="Orientación"
        values={ORIENTATIONS}
        labels={ORIENTATION_LABELS}
        value={orientation}
        onChange={setOrientation}
      />
      <Choice
        id={`${id}-noise`}
        label="Ruido"
        values={NOISE_LEVELS}
        labels={NOISE_LABELS}
        value={noise}
        onChange={setNoise}
      />
      <div className="col-span-2 flex flex-col gap-1">
        <label htmlFor={`${id}-scope`} className="text-xs font-medium">
          Obra
        </label>
        <NativeSelect
          id={`${id}-scope`}
          value={scope}
          onChange={(event) => {
            const next = event.target.value;
            setScope(
              (REMODEL_SCOPES as readonly string[]).includes(next)
                ? (next as RemodelScope)
                : "",
            );
          }}
        >
          <option value="">La que sugiera la visita</option>
          {REMODEL_SCOPES.map((option) => (
            <option key={option} value={option}>
              {SCOPE_LABELS[option]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="col-span-2 flex flex-col gap-1 sm:col-span-3 lg:col-span-4">
        <label htmlFor={`${id}-notes`} className="text-xs font-medium">
          Notas
        </label>
        <textarea
          id={`${id}-notes`}
          rows={2}
          maxLength={VISIT_NOTES_MAX_LENGTH}
          placeholder="Patio al fondo, techo de chapa en la cocina"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none md:text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        />
      </div>
      <div className="col-span-2 flex items-center gap-2 sm:col-span-3 lg:col-span-4">
        <Button type="submit" disabled={pending}>
          <Plus aria-hidden="true" />
          Anotar visita
        </Button>
        <EntryStatus result={result} />
      </div>
    </form>
  );
}
