import "server-only";

import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

import { runIngestionJob } from "@/modules/ingestion/application/run-ingestion-job";
import type { EvaluationTrigger } from "@/modules/real-estate/application/evaluation-store";
import { REAL_ESTATE_EVALUATION_VERSION } from "@/modules/real-estate/application/real-estate-evaluation";
import {
  createEvaluationAdmission,
  createEvaluationExecutor,
  ensureEvaluation,
  evaluationStatus,
  EVALUATION_JOB_KIND,
  EVALUATION_SOURCE_ID,
  type EvaluationStatus,
} from "@/modules/real-estate/application/real-estate-evaluation-job";
import { getEvaluationStore } from "@/server/persistence/get-evaluation-store";
import { getIngestionJobStore } from "@/server/persistence/get-ingestion-job-store";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";
import { saveReadCheckpoints } from "@/server/read-cache/runtime-row-tables";
import { evaluateMarket } from "@/server/real-estate/evaluate-market";
import { deliverAlertsForRun } from "@/server/real-estate/real-estate-alerts";

/**
 * Raíz de composición de la evaluación de inmuebles (`F15-03`). La alcanzan las
 * Server Actions, que ya resolvieron el modo; los getters de persistencia tiran
 * `RuntimeLockedError` en un runtime trabado igual (`TM-04`). Un proceso corre a
 * lo sumo un worker; entre procesos decide el lease de la fuente (ADR 0015).
 */
let activeWorker: Promise<void> | null = null;

const now = () => new Date().toISOString();

function planDependencies() {
  return {
    jobs: getIngestionJobStore(),
    store: getEvaluationStore(),
    budgets: getSourceBudgetStore(),
    now,
  };
}

export function ensureEvaluationForRequest(
  trigger: EvaluationTrigger,
): Promise<{ status: EvaluationStatus; runWorker: boolean }> {
  return ensureEvaluation(trigger, planDependencies());
}

export function readEvaluationStatus(): Promise<EvaluationStatus> {
  return evaluationStatus(planDependencies());
}

/** Arranca el worker si este proceso no tiene uno. No lo espera. */
export function startEvaluationWorker(): Promise<void> {
  if (activeWorker !== null) return activeWorker;
  activeWorker = runEvaluation()
    .catch((error: unknown) => {
      // Sólo el tipo: el mensaje puede traer un host, un puerto o SQL (`TM-02`).
      console.error(
        "real estate evaluation worker failed",
        error instanceof Error ? error.name : typeof error,
      );
    })
    .finally(() => {
      activeWorker = null;
    });
  return activeWorker;
}

/**
 * Si hay una corrida de esta versión para mostrar. Sin ella la página no tiene
 * nada que leer, así que la evaluación no espera a las ubicaciones: primero se
 * ve algo y después se pone al día.
 */
export async function hasCurrentEvaluation(): Promise<boolean> {
  const head = await getEvaluationStore().readHead();
  return head?.ruleVersion === REAL_ESTATE_EVALUATION_VERSION;
}

/** Encola si hace falta y corre después de la respuesta, sin esperar. */
export async function requestEvaluation(
  trigger: EvaluationTrigger,
  schedule: (task: () => Promise<void>) => void,
): Promise<EvaluationStatus> {
  try {
    const result = await ensureEvaluationForRequest(trigger);
    if (result.runWorker) schedule(() => startEvaluationWorker());
    return result.status;
  } catch (error) {
    console.error(
      "real estate evaluation request failed",
      error instanceof Error ? error.name : typeof error,
    );
    return { state: "fresh" };
  }
}

export async function runEvaluation(): Promise<void> {
  const jobs = getIngestionJobStore();
  const store = getEvaluationStore();
  const budgets = getSourceBudgetStore();
  const holder = `web/${hostname().replace(/[^A-Za-z0-9.-]/gu, "-")}/${process.pid}/${randomUUID().slice(0, 8)}`;
  const open = (
    await jobs.listJobs({
      sourceId: EVALUATION_SOURCE_ID,
      statuses: ["open"],
      limit: 5,
    })
  ).filter((job) => job.kind === EVALUATION_JOB_KIND);

  for (const job of open)
    await runIngestionJob(
      { jobId: job.jobId, holder },
      {
        store: jobs,
        execute: createEvaluationExecutor({
          store,
          budgets,
          evaluate: evaluateMarket,
          now,
          newId: () => randomUUID(),
          afterPublish: deliverAlertsForRun,
        }),
        now,
        sleep: (ms) => sleep(ms),
        newLeaseToken: () => randomUUID(),
        startHeartbeat: (beat, intervalMs) => {
          const timer = setInterval(() => void beat(), intervalMs);
          timer.unref();
          return () => clearInterval(timer);
        },
        admitItem: createEvaluationAdmission({ budgets, now }),
      },
    );
  if (open.length > 0) await saveReadCheckpoints();
}
