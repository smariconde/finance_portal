import type { IngestionJobStore } from "@/modules/ingestion/application/ingestion-job-store";
import { checkSourceBudget } from "@/modules/ingestion/application/metered-egress-fetch";
import type {
  IngestionJobAdmission,
  IngestionJobExecutor,
} from "@/modules/ingestion/application/run-ingestion-job";
import type { SourceBudgetStore } from "@/modules/ingestion/application/source-budget-store";
import type { IngestionJob } from "@/modules/ingestion/domain/ingestion-job";

import {
  sameInputVersions,
  type EvaluationHead,
  type EvaluationInputVersions,
  type EvaluationStore,
  type EvaluationTrigger,
} from "./evaluation-store";
import {
  evaluationContentHash,
  REAL_ESTATE_EVALUATION_VERSION,
  type EvaluationPayload,
  type UnitEvaluation,
} from "./real-estate-evaluation";

/**
 * Cuándo evaluar de nuevo y el job que lo hace (`F15-03`, enmienda del
 * 2026-12-16 de la ADR 0089).
 *
 * - **Hace falta** una corrida si alguna tabla que la corrida lee cambió de
 *   versión desde la última, o si no hubo ninguna.
 * - **Al abrir una superficie** se espera a que el barrido termine: con un
 *   avistaje en los últimos 15 minutos no se encola, así un barrido en curso no
 *   dispara una corrida por página. Una decisión del owner encola enseguida.
 * - **El job** es de un ítem (`market`) bajo el lease, el tope diario y el kill
 *   switch de la fuente interna `inmuebles-evaluacion`, que no sale a la red. El
 *   plan es siempre el mismo, así que dos aperturas a la vez encuentran el mismo
 *   job abierto.
 */
export const EVALUATION_JOB_KIND = "real_estate_evaluation";
export const EVALUATION_SOURCE_ID = "inmuebles-evaluacion";
export const EVALUATION_DATASET_ID = "real-estate.evaluation";
export const EVALUATION_SUBJECT = "market";
/** Sin avistajes durante este tiempo, el barrido terminó. */
export const SWEEP_QUIET_MS = 15 * 60 * 1000;

/** Lo que ve la página: estados y códigos, nunca un mensaje (`TM-02`). */
export type EvaluationStatus =
  | { readonly state: "fresh" }
  | { readonly state: "running" }
  /** El barrido sigue: se evalúa cuando termina. */
  | { readonly state: "settling" }
  | {
      readonly state: "blocked";
      readonly reason:
        "daily_budget_exhausted" | "source_disabled" | "budget_undeclared";
      readonly resumesAt: string | null;
    };

export type EvaluationPlanDependencies = {
  readonly jobs: IngestionJobStore;
  readonly store: Pick<
    EvaluationStore,
    "readHead" | "readInputVersions" | "readLastSighting"
  >;
  readonly budgets: SourceBudgetStore;
  readonly now: () => string;
};

function isCurrent(
  head: EvaluationHead,
  versions: EvaluationInputVersions,
): boolean {
  return (
    head.ruleVersion === REAL_ESTATE_EVALUATION_VERSION &&
    sameInputVersions(head.inputVersions, versions)
  );
}

async function openEvaluationJobs(
  jobs: IngestionJobStore,
): Promise<IngestionJob[]> {
  return (
    await jobs.listJobs({
      sourceId: EVALUATION_SOURCE_ID,
      statuses: ["open"],
      limit: 5,
    })
  ).filter((job) => job.kind === EVALUATION_JOB_KIND);
}

/**
 * Encola una corrida si hace falta. Devuelve el estado y si hay que arrancar el
 * worker; nunca evalúa en el request.
 */
export async function ensureEvaluation(
  trigger: EvaluationTrigger,
  dependencies: EvaluationPlanDependencies,
): Promise<{ readonly status: EvaluationStatus; readonly runWorker: boolean }> {
  const { jobs, store, now } = dependencies;
  if ((await openEvaluationJobs(jobs)).length > 0)
    return { status: { state: "running" }, runWorker: true };

  const [head, versions] = await Promise.all([
    store.readHead(),
    store.readInputVersions(),
  ]);
  if (head !== null && isCurrent(head, versions))
    return { status: { state: "fresh" }, runWorker: false };

  // Una corrida de otra versión se rehace sin esperar al barrido: lo que le
  // falta no depende de él.
  if (
    trigger === "surface_open" &&
    head !== null &&
    head.ruleVersion === REAL_ESTATE_EVALUATION_VERSION
  ) {
    const lastSighting = await store.readLastSighting();
    if (
      lastSighting !== null &&
      Date.parse(now()) - Date.parse(lastSighting) < SWEEP_QUIET_MS
    )
      return { status: { state: "settling" }, runWorker: false };
  }

  const verdict = await checkSourceBudget(
    dependencies.budgets,
    EVALUATION_SOURCE_ID,
    1,
    now(),
  );
  if (verdict.status !== "allowed")
    return {
      status: {
        state: "blocked",
        reason: verdict.status,
        resumesAt:
          verdict.status === "daily_budget_exhausted"
            ? verdict.resumesAt
            : null,
      },
      runWorker: false,
    };

  await jobs.createJob(
    {
      kind: EVALUATION_JOB_KIND,
      sourceId: EVALUATION_SOURCE_ID,
      datasetId: EVALUATION_DATASET_ID,
      parserVersion: REAL_ESTATE_EVALUATION_VERSION,
      selectionVersion: null,
      subjects: [EVALUATION_SUBJECT],
      maxAttempts: 2,
    },
    { now: now() },
  );
  return { status: { state: "running" }, runWorker: true };
}

/** Si la corrida guardada está al día, sin encolar nada. */
export async function evaluationStatus(
  dependencies: Omit<EvaluationPlanDependencies, "budgets">,
): Promise<EvaluationStatus> {
  if ((await openEvaluationJobs(dependencies.jobs)).length > 0)
    return { state: "running" };
  const [head, versions] = await Promise.all([
    dependencies.store.readHead(),
    dependencies.store.readInputVersions(),
  ]);
  return head !== null && isCurrent(head, versions)
    ? { state: "fresh" }
    : { state: "settling" };
}

export function createEvaluationAdmission(dependencies: {
  readonly budgets: SourceBudgetStore;
  readonly now: () => string;
}): () => Promise<IngestionJobAdmission> {
  return async () => {
    const verdict = await checkSourceBudget(
      dependencies.budgets,
      EVALUATION_SOURCE_ID,
      1,
      dependencies.now(),
    );
    switch (verdict.status) {
      case "allowed":
        return { status: "ready" };
      case "daily_budget_exhausted":
        return {
          status: "daily_budget_exhausted",
          resumesAt: verdict.resumesAt,
        };
      case "source_disabled":
      case "budget_undeclared":
        return {
          status: "source_disabled",
          reason: `${EVALUATION_SOURCE_ID}: ${verdict.status}`,
        };
    }
  };
}

/** Lo que la corrida lee del mercado, con el corte que le toca. */
export type EvaluationInputs = (input: {
  readonly evaluatedAt: string;
  readonly previous: ReadonlyMap<
    string,
    Pick<UnitEvaluation, "verdict" | "passingSince">
  >;
}) => Promise<EvaluationPayload>;

/**
 * El ejecutor del ítem: gasta un pedido de la cuota, lee las versiones **antes**
 * que el mercado (si una escritura cae en el medio, la próxima apertura vuelve
 * a evaluar), calcula y publica todo en una transacción.
 */
export function createEvaluationExecutor(dependencies: {
  readonly store: Pick<
    EvaluationStore,
    "readHead" | "readVerdicts" | "readInputVersions" | "publish"
  >;
  readonly budgets: SourceBudgetStore;
  readonly evaluate: EvaluationInputs;
  readonly now: () => string;
  readonly newId: () => string;
  /**
   * Lo que corre con la corrida ya publicada: las alertas (`F15-04`). Una
   * falla ahí no deshace ni falla la corrida.
   */
  readonly afterPublish?: (run: {
    readonly runId: string;
    readonly evaluatedAt: string;
    readonly payload: EvaluationPayload;
  }) => Promise<unknown>;
}): IngestionJobExecutor {
  return async () => {
    const { store, now, newId } = dependencies;
    const spent = await dependencies.budgets.consume(
      EVALUATION_SOURCE_ID,
      now(),
    );
    if (spent.status !== "allowed")
      return {
        kind: "source_signal",
        signal: "refused",
        ingestionRunId: null,
        retryAfter: null,
        message: spent.status,
      };
    try {
      const startedAt = now();
      const inputVersions: EvaluationInputVersions =
        await store.readInputVersions();
      const head = await store.readHead();
      const previous =
        head === null ? new Map() : await store.readVerdicts(head.runId);
      const evaluatedAt = now();
      const payload = await dependencies.evaluate({ evaluatedAt, previous });
      const ingestionRunId = newId();
      const runId = newId();
      await store.publish({
        runId,
        evaluatedAt,
        publishedAt: now(),
        inputVersions,
        payload,
        contentHash: evaluationContentHash(payload),
        ingestionRun: {
          runId: ingestionRunId,
          sourceId: EVALUATION_SOURCE_ID,
          datasetId: EVALUATION_DATASET_ID,
          startedAt,
        },
      });
      if (dependencies.afterPublish !== undefined)
        await dependencies
          .afterPublish({ runId, evaluatedAt, payload })
          .catch(() => undefined);
      return { kind: "ingested", ingestionRunId };
    } catch (cause) {
      return {
        kind: "executor_error",
        message: cause instanceof Error ? cause.name : typeof cause,
      };
    }
  };
}
