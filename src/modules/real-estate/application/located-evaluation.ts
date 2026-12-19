import type { EvaluationTrigger } from "./evaluation-store";
import type { EvaluationStatus } from "./real-estate-evaluation-job";
import type { LocationRefreshStatus } from "./listing-location-refresh";

/**
 * La evaluación espera a la ubicación (`located-evaluation-1.0.0`, `F15-11`,
 * decisión del owner del 2026-12-19: «prefiero que las evaluaciones estén
 * hechas bien, con ubicación»). Lo medido ese día: el barrido de La Voz terminó
 * a las 12:22 y se evaluó en el acto, con 518 unidades sin parcela ni valor de
 * la tierra, porque la ubicación sólo se pedía al abrir la página.
 *
 * Una ubicación está al día cuando no queda nada por pedir (`fresh`) o lo que
 * queda ya falló y espera «Reintentar» (`failed`): eso no se arregla esperando.
 * Corriendo o sin cuota, la evaluación espera; sin cuota, hasta el día
 * siguiente.
 */
export const LOCATED_EVALUATION_VERSION = "located-evaluation-1.0.0";

/** Pasadas de ubicación seguidas: Georef destapa puntos que la siguiente ubica. */
export const MAX_LOCATION_PASSES = 4;

export function locationSettled(status: LocationRefreshStatus): boolean {
  return status.state === "fresh" || status.state === "failed";
}

export type LocatedEvaluationStatus =
  | EvaluationStatus
  | {
      readonly state: "waiting_locations";
      /** Una fuente de ubicación sin cuota o apagada: esperar no la destraba. */
      readonly blocked: boolean;
      /** Cuándo vuelve la cuota de la fuente que frena, si es eso. */
      readonly resumesAt: string | null;
    };

export type LocationStep = {
  readonly status: LocationRefreshStatus;
  readonly runWorker: boolean;
};

export type LocatedEvaluationDependencies = {
  /** Informa o planea la ubicación (`ensureLocationRefresh`), sin bajar nada. */
  readonly ensureLocation: () => Promise<LocationStep>;
  /** Corre los jobs de ubicación abiertos y espera a que terminen. */
  readonly runLocation: () => Promise<void>;
  /** Encola la evaluación si hace falta y la corre (`ensureEvaluation`). */
  readonly evaluate: (trigger: EvaluationTrigger) => Promise<EvaluationStatus>;
};

function waiting(status: LocationRefreshStatus): LocatedEvaluationStatus {
  return {
    state: "waiting_locations",
    blocked: status.state === "blocked",
    resumesAt: status.state === "blocked" ? status.resumesAt : null,
  };
}

/**
 * El primer paso, en el request: si la ubicación está al día evalúa; si no,
 * dice que espera y si hay que arrancar el worker que ubica y después evalúa.
 */
export async function requestLocatedEvaluation(
  trigger: EvaluationTrigger,
  dependencies: Pick<
    LocatedEvaluationDependencies,
    "ensureLocation" | "evaluate"
  >,
): Promise<{
  readonly status: LocatedEvaluationStatus;
  readonly startWorker: boolean;
}> {
  const location = await dependencies.ensureLocation();
  if (locationSettled(location.status))
    return {
      status: await dependencies.evaluate(trigger),
      startWorker: false,
    };
  return { status: waiting(location.status), startWorker: location.runWorker };
}

/**
 * El worker: ubica en pasadas mientras haya algo que pedir y, cuando la
 * ubicación queda al día, evalúa con el mismo disparador que lo arrancó. Sin
 * cuota se detiene: la evaluación queda para el próximo barrido o visita.
 */
export async function locateThenEvaluate(
  trigger: EvaluationTrigger,
  dependencies: LocatedEvaluationDependencies,
): Promise<LocatedEvaluationStatus> {
  for (let pass = 0; pass < MAX_LOCATION_PASSES; pass += 1) {
    await dependencies.runLocation();
    const location = await dependencies.ensureLocation();
    if (locationSettled(location.status)) return dependencies.evaluate(trigger);
    if (!location.runWorker) return waiting(location.status);
  }
  // Quedan puntos tras las pasadas: la próxima visita o barrido sigue.
  return { state: "waiting_locations", blocked: false, resumesAt: null };
}
