"use client";

import { CirclePause, Hourglass, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { formatDateTime } from "@/app/_components/trading-format";
import { cn } from "@/lib/utils";

import { refreshEvaluation, type EvaluationRefreshResult } from "../actions";

// Un sondeo es una Server Action que lee jobs y versiones: cada 10 s mientras
// evalúa, cada minuto mientras el barrido sigue (`F10-09`, ADR 0090).
const RUNNING_POLL_MS = 10_000;
const SETTLING_POLL_MS = 60_000;

const BLOCKED_COPY: Readonly<
  Record<
    Extract<EvaluationRefreshResult, { state: "blocked" }>["reason"],
    string
  >
> = {
  daily_budget_exhausted: "tope del día",
  source_disabled: "apagada",
  budget_undeclared: "sin tope declarado",
};

/**
 * Pone al día la evaluación al abrir la lista o el mapa (`F15-03`): si algo
 * cambió desde la última corrida, se evalúa otra y la página se relee al
 * terminar. Una línea mientras trabaja; nada cuando está al día.
 */
export function EvaluationRefresh({
  evaluatedAt,
  renderedAt,
}: {
  /** El corte de la corrida que la página muestra, o `null` si no hay. */
  readonly evaluatedAt: string | null;
  /**
   * Cuándo la renderizó el servidor: una acción del owner relee la página y
   * encola otra corrida, así que cada render vuelve a preguntar.
   */
  readonly renderedAt: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<EvaluationRefreshResult | null>(null);
  const worked = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      const next = await refreshEvaluation();
      if (cancelled) return;
      setStatus(next);
      // Sin cuota de ubicación no hay nada que sondear hasta que vuelva.
      const waiting =
        next.state === "running" ||
        (next.state === "waiting_locations" && !next.blocked);
      if (waiting) worked.current = true;
      else if (next.state === "fresh" && worked.current) {
        worked.current = false;
        router.refresh();
      }
      if (waiting || next.state === "settling")
        timer = setTimeout(
          () => void loop(),
          waiting ? RUNNING_POLL_MS : SETTLING_POLL_MS,
        );
    };
    void loop();
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [router, evaluatedAt, renderedAt]);

  if (status === null || status.state === "unavailable") return null;
  if (status.state === "fresh") return null;

  const since =
    evaluatedAt === null ? null : (
      <span className="text-muted-foreground">
        {" "}
        · mostrando{" "}
        <time className="numeric" dateTime={evaluatedAt}>
          {formatDateTime(evaluatedAt)}
        </time>
      </span>
    );

  if (status.state === "blocked")
    return (
      <Line icon={CirclePause} warning>
        Evaluación: {BLOCKED_COPY[status.reason]}
        {since}
      </Line>
    );

  if (status.state === "waiting_locations" && status.blocked)
    return (
      <Line icon={CirclePause} warning>
        {status.resumesAt === null ? (
          "Se evalúa al ubicar: ubicación frenada"
        ) : (
          <>
            Se evalúa al ubicar: cuota hasta{" "}
            <time className="numeric" dateTime={status.resumesAt}>
              {formatDateTime(status.resumesAt)}
            </time>
          </>
        )}
        {since}
      </Line>
    );

  if (status.state === "settling")
    return (
      <Line icon={Hourglass}>
        Barrido en curso: se evalúa al terminar
        {since}
      </Line>
    );

  return (
    <Line icon={RefreshCw} spinning>
      {status.state === "waiting_locations"
        ? "Evaluando cuando terminen las ubicaciones"
        : "Evaluando el mercado"}
      {since}
    </Line>
  );
}

function Line({
  icon: Icon,
  spinning = false,
  warning = false,
  children,
}: {
  readonly icon: typeof RefreshCw;
  readonly spinning?: boolean;
  readonly warning?: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <section
      aria-label="Evaluación de los avisos"
      className="flex items-center gap-3 rounded-lg border bg-card px-4 py-2.5 text-sm"
    >
      <p role="status" className="flex min-w-0 items-center gap-2">
        <Icon
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            warning ? "text-warning" : "text-muted-foreground",
            spinning && "motion-safe:animate-spin",
          )}
        />
        <span className="min-w-0">{children}</span>
      </p>
    </section>
  );
}
