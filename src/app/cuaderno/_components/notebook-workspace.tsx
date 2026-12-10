"use client";

import {
  Archive,
  ArchiveRestore,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleMinus,
  CircleX,
  Eye,
  EyeOff,
  FlaskConical,
  Gavel,
  NotebookPen,
  ScanEye,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Fold } from "@/app/_components/fold";
import { Segmented } from "@/app/_components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  NoteKind,
  PredictionResolution,
} from "@/modules/assistant-notebook/domain/assistant-notebook";
import type { ResolvedNote } from "@/modules/owner-mcp/application/notes-dataset";

import { setNoteArchived, type ArchiveResult } from "../actions";

const KIND: Record<
  NoteKind,
  { label: string; plural: string; icon: LucideIcon }
> = {
  observation: { label: "Observación", plural: "Observaciones", icon: ScanEye },
  hypothesis: { label: "Hipótesis", plural: "Hipótesis", icon: FlaskConical },
  decision: { label: "Decisión", plural: "Decisiones", icon: Gavel },
  open_question: {
    label: "Pregunta abierta",
    plural: "Preguntas",
    icon: CircleHelp,
  },
};

type Filter = "all" | NoteKind;

const date = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayOf = (on: string) =>
  date.format(new Date(`${on.slice(0, 10)}T00:00:00Z`));
const number = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });

/** Adónde lleva el sujeto de una nota; un tema no es una página. */
function subjectHref(subject: string): Route | null {
  const [kind, ...rest] = subject.split(":");
  const id = rest.join(":");
  if (kind === "company") return `/valuacion/${id}` as Route;
  if (kind === "property") return `/inmuebles/${id}` as Route;
  if (kind === "trade") return `/diario/${id}` as Route;
  return null;
}

function subjectLabel(subject: string): string {
  const [kind, ...rest] = subject.split(":");
  const id = rest.join(":");
  if (kind === "topic") {
    const words = id.replaceAll("-", " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return id;
}

const RESOLUTION: Record<
  PredictionResolution["status"],
  { label: string; icon: LucideIcon; className: string; text: string }
> = {
  pending: {
    label: "Pendiente",
    text: "text-info",
    icon: CircleDashed,
    className: "border-info-border bg-info-surface text-info",
  },
  confirmed: {
    label: "Se cumplió",
    text: "text-positive",
    icon: CircleCheck,
    className: "border-positive-border bg-positive-surface text-positive",
  },
  refuted: {
    label: "No se cumplió",
    text: "text-negative",
    icon: CircleX,
    className: "border-negative-border bg-negative-surface text-negative",
  },
  undecidable: {
    label: "Indecidible",
    text: "text-muted-foreground",
    icon: CircleMinus,
    className: "border-border bg-muted text-muted-foreground",
  },
};

const UNDECIDABLE_REASON = {
  subject_not_stored: "el sujeto ya no está guardado",
  value_missing: "falta el dato",
} as const;

function ResolutionMark({ resolution }: { resolution: PredictionResolution }) {
  const config = RESOLUTION[resolution.status];
  const Icon = config.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", config.className)}>
      <Icon aria-hidden="true" />
      {config.label}
    </Badge>
  );
}

/** Cuántas predicciones hay en cada estado, entre las notas a la vista. */
function PredictionTally({ notes }: { notes: readonly ResolvedNote[] }) {
  const counts = { pending: 0, confirmed: 0, refuted: 0, undecidable: 0 };
  for (const note of notes)
    if (note.resolution !== null) counts[note.resolution.status] += 1;
  const total =
    counts.pending + counts.confirmed + counts.refuted + counts.undecidable;
  if (total === 0) return null;
  return (
    <section
      aria-label="Predicciones"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"
    >
      <span className="font-medium">Predicciones</span>
      {(Object.keys(counts) as PredictionResolution["status"][]).map(
        (status) => {
          const config = RESOLUTION[status];
          const Icon = config.icon;
          return (
            <span
              key={status}
              className={cn(
                "flex items-center gap-1.5",
                counts[status] === 0 && "text-muted-foreground",
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn("size-4", counts[status] > 0 && config.text)}
              />
              <span className="numeric font-medium">{counts[status]}</span>
              <span className="text-muted-foreground">
                {config.label.toLowerCase()}
              </span>
            </span>
          );
        },
      )}
    </section>
  );
}

function NoteItem({
  note,
  pending,
  failed,
  onArchive,
}: {
  note: ResolvedNote;
  pending: boolean;
  failed: boolean;
  onArchive: (archived: boolean) => void;
}) {
  const kind = KIND[note.kind];
  const KindIcon = kind.icon;
  const href = subjectHref(note.subject);
  const label = subjectLabel(note.subject);
  const headingId = `nota-${note.number}`;

  return (
    <li>
      <article
        aria-labelledby={headingId}
        className={cn(
          "grid grid-cols-[2.5rem_1fr_auto] gap-x-2 border-b py-4 sm:grid-cols-[4rem_1fr_auto] sm:gap-x-4",
          note.archived && "text-muted-foreground",
        )}
      >
        <span className="numeric pt-0.5 text-sm text-muted-foreground">
          #{note.number}
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <h2
            id={headingId}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <KindIcon aria-hidden="true" className="size-4 shrink-0" />
              {kind.label}
            </span>
            {href === null ? (
              <span className="font-medium text-foreground">{label}</span>
            ) : (
              <Link
                href={href}
                className="numeric font-medium text-foreground underline-offset-4 hover:underline"
              >
                {label}
              </Link>
            )}
            <span className="text-xs text-muted-foreground">
              {note.author === "owner" ? "Owner" : "Asistente"} ·{" "}
              <time dateTime={note.writtenAt}>{dayOf(note.writtenAt)}</time>
              {note.archived ? " · archivada" : null}
            </span>
          </h2>
          <p className="max-w-prose text-sm whitespace-pre-wrap break-words">
            {note.text}
          </p>
          {note.prediction === null || note.resolution === null ? null : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <ResolutionMark resolution={note.resolution} />
              <span className="numeric">
                {note.prediction.field.split(".")[1]}{" "}
                {note.prediction.operator === "above" ? ">" : "<"}{" "}
                {number.format(Number(note.prediction.value))}
              </span>
              <span className="text-xs text-muted-foreground">
                {note.resolution.status === "pending" ? "vence" : "venció"}{" "}
                <time dateTime={note.prediction.dueOn}>
                  {dayOf(note.prediction.dueOn)}
                </time>
                {note.resolution.status === "confirmed" ||
                note.resolution.status === "refuted" ? (
                  <>
                    {" "}
                    · guardado{" "}
                    <span className="numeric">
                      {number.format(note.resolution.observed)}
                    </span>
                  </>
                ) : null}
                {note.resolution.status === "undecidable"
                  ? ` · ${UNDECIDABLE_REASON[note.resolution.reason]}`
                  : null}
              </span>
            </div>
          )}
          {note.evidence.length === 0 ? null : (
            <Fold
              divided={false}
              summary={`Evidencia (${note.evidence.length})`}
              contentClassName="pt-2"
            >
              <ul className="flex flex-col gap-1 text-xs">
                {note.evidence.map((item, index) => (
                  <li
                    key={`${item.ref}-${item.field ?? ""}-${index}`}
                    className="flex flex-wrap gap-x-2"
                  >
                    <span className="numeric text-foreground">
                      {item.ref}
                      {item.field === undefined ? "" : ` · ${item.field}`}
                    </span>
                    <span className="numeric">{item.value}</span>
                    <span className="text-muted-foreground">
                      al <time dateTime={item.asOf}>{dayOf(item.asOf)}</time>
                    </span>
                  </li>
                ))}
              </ul>
            </Fold>
          )}
        </div>
        <div className="flex items-start gap-2 sm:justify-end">
          {failed ? (
            <span role="status" className="pt-1 text-xs text-negative">
              No se guardó
            </span>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => onArchive(!note.archived)}
            aria-label={`${note.archived ? "Devolver" : "Archivar"} la nota ${note.number}`}
          >
            {note.archived ? (
              <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
            ) : (
              <Archive data-icon="inline-start" aria-hidden="true" />
            )}
            <span className="sr-only sm:not-sr-only">
              {note.archived ? "Devolver" : "Archivar"}
            </span>
          </Button>
        </div>
      </article>
    </li>
  );
}

/**
 * Las notas de la más nueva a la más vieja, filtradas por tipo en el cliente
 * (son pocas). Archivar es un botón por nota, sin nada que llenar.
 */
export function NotebookWorkspace({
  notes,
}: {
  readonly notes: readonly ResolvedNote[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<number | null>(null);

  const archivedCount = notes.filter((note) => note.archived).length;
  const visible = useMemo(
    () => notes.filter((note) => showArchived || !note.archived),
    [notes, showArchived],
  );
  const shown = visible.filter(
    (note) => filter === "all" || note.kind === filter,
  );

  const archive = (note: number, archived: boolean) =>
    startTransition(async () => {
      const result: ArchiveResult = await setNoteArchived({ note, archived });
      setFailure(result === "recorded" || result === "unchanged" ? null : note);
      if (result === "recorded" || result === "unchanged") router.refresh();
    });

  if (notes.length === 0)
    return (
      <section
        aria-label="Cuaderno vacío"
        className="flex flex-col items-start gap-2 border-y py-8"
      >
        <NotebookPen
          aria-hidden="true"
          className="size-5 text-muted-foreground"
        />
        <p className="font-medium">Todavía no hay notas</p>
        <p className="text-sm text-muted-foreground">
          El asistente las escribe desde el MCP con{" "}
          <code className="numeric">write_note</code>.
        </p>
      </section>
    );

  const options: { value: Filter; label: string }[] = [
    { value: "all", label: `Todas ${visible.length}` },
    ...(Object.keys(KIND) as NoteKind[]).map((kind) => ({
      value: kind,
      label: `${KIND[kind].plural} ${visible.filter((note) => note.kind === kind).length}`,
    })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto">
          <Segmented
            label="Tipo de nota"
            options={options}
            value={filter}
            onChange={setFilter}
          />
        </div>
        {archivedCount === 0 ? null : (
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={showArchived}
            onClick={() => setShowArchived((value) => !value)}
          >
            {showArchived ? (
              <EyeOff data-icon="inline-start" aria-hidden="true" />
            ) : (
              <Eye data-icon="inline-start" aria-hidden="true" />
            )}
            Archivadas
            <span className="numeric text-muted-foreground">
              {archivedCount}
            </span>
          </Button>
        )}
      </div>
      <PredictionTally notes={visible} />
      {shown.length === 0 ? (
        <p className="border-y py-6 text-sm text-muted-foreground">
          No hay notas de este tipo a la vista.
        </p>
      ) : (
        <ol aria-label="Notas" className="border-t">
          {shown.map((note) => (
            <NoteItem
              key={note.number}
              note={note}
              pending={pending}
              failed={failure === note.number}
              onArchive={(archived) => archive(note.number, archived)}
            />
          ))}
        </ol>
      )}
    </div>
  );
}
