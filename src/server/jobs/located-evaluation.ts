import "server-only";

import type { EvaluationTrigger } from "@/modules/real-estate/application/evaluation-store";
import {
  locateThenEvaluate,
  requestLocatedEvaluation,
  type LocatedEvaluationStatus,
} from "@/modules/real-estate/application/located-evaluation";

import {
  ensureLocationRefreshForRequest,
  startLocationRefreshWorker,
} from "./listing-location-refresh";
import { requestEvaluation } from "./real-estate-evaluation";

/**
 * Raíz de composición de `located-evaluation-1.0.0` (`F15-11`): la evaluación
 * que dispara un barrido o una visita espera a que la ubicación quede al día.
 * Un proceso corre a lo sumo una cadena; entre procesos deciden los leases de
 * cada fuente, como en los dos workers que encadena.
 */
let activeChain: Promise<void> | null = null;

const ensureLocation = () =>
  ensureLocationRefreshForRequest({ retryFailures: false });

/** Ubica y después evalúa, sin que nadie espere. */
export function startLocatedEvaluation(
  trigger: EvaluationTrigger,
): Promise<void> {
  if (activeChain !== null) return activeChain;
  activeChain = locateThenEvaluate(trigger, {
    ensureLocation,
    runLocation: () => startLocationRefreshWorker(),
    // Ya fuera del request: la cadena espera al worker de la evaluación. `after()`
    // sostiene la función sólo hasta que esta promesa termina; sin esperarlo, el
    // job quedaba encolado hasta la próxima visita (medido: hasta 6 h 44).
    evaluate: async (next) => {
      let worker: Promise<void> = Promise.resolve();
      const status = await requestEvaluation(next, (task) => {
        worker = task();
      });
      await worker;
      return status;
    },
  })
    .then(() => undefined)
    .catch((error: unknown) => {
      // Sólo el tipo: el mensaje puede traer un host, un puerto o SQL (`TM-02`).
      console.error(
        "located evaluation failed",
        error instanceof Error ? error.name : typeof error,
      );
    })
    .finally(() => {
      activeChain = null;
    });
  return activeChain;
}

/**
 * En el request: evalúa si la ubicación está al día; si no, arranca la cadena
 * después de la respuesta y contesta que espera.
 */
export async function requestEvaluationWhenLocated(
  trigger: EvaluationTrigger,
  schedule: (task: () => Promise<void>) => void,
): Promise<LocatedEvaluationStatus> {
  const result = await requestLocatedEvaluation(trigger, {
    ensureLocation,
    evaluate: (next) => requestEvaluation(next, schedule),
  });
  if (result.startWorker) schedule(() => startLocatedEvaluation(trigger));
  return result.status;
}
