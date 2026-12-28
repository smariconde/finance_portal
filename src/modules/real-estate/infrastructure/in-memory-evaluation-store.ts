import {
  evaluationIndexOf,
  REAL_ESTATE_EVALUATION_VERSION,
} from "../application/real-estate-evaluation";
import {
  EVALUATION_INPUT_TABLES,
  EVALUATION_RUNS_KEPT,
  type EvaluationInputVersions,
  type EvaluationPublication,
  type EvaluationStore,
} from "../application/evaluation-store";

/** Todas las tablas sin escribir: la versión de una base vacía. */
export const NO_INPUT_VERSIONS: EvaluationInputVersions = Object.fromEntries(
  EVALUATION_INPUT_TABLES.map((table) => [table, null]),
) as EvaluationInputVersions;

/**
 * Doble de prueba del store de corridas de evaluación (`F15-03`): guarda las
 * publicaciones en orden y deja mover a mano las versiones de las tablas y el
 * último avistaje. Ninguna raíz de composición lo construye.
 */
export function createInMemoryEvaluationStore(
  initial: {
    readonly versions?: EvaluationInputVersions;
    readonly lastSighting?: string | null;
  } = {},
): EvaluationStore & {
  readonly runs: () => readonly EvaluationPublication[];
  setVersions(versions: EvaluationInputVersions): void;
  setLastSighting(at: string | null): void;
} {
  let runs: EvaluationPublication[] = [];
  let versions = initial.versions ?? NO_INPUT_VERSIONS;
  let lastSighting = initial.lastSighting ?? null;
  const latest = () => runs.at(-1) ?? null;

  return {
    runs: () => runs,
    setVersions(next) {
      versions = next;
    },
    setLastSighting(at) {
      lastSighting = at;
    },
    async readLatest() {
      const run = latest();
      if (run === null) return null;
      return {
        summary: run.payload.summary,
        units: run.payload.units,
        runId: run.runId,
        evaluatedAt: run.evaluatedAt,
        inputHash: run.contentHash,
      };
    },
    async readToday() {
      const run = latest();
      return run === null
        ? null
        : {
            runId: run.runId,
            evaluatedAt: run.evaluatedAt,
            today: run.payload.today,
          };
    },
    async readIndex() {
      const run = latest();
      return run === null
        ? null
        : {
            runId: run.runId,
            evaluatedAt: run.evaluatedAt,
            summary: run.payload.summary,
            index: evaluationIndexOf(
              run.payload.units,
              run.payload.barrioPrices,
            ),
          };
    },
    async readAssistantRows() {
      const run = latest();
      return run === null || run.payload.assistantRows === undefined
        ? null
        : {
            runId: run.runId,
            evaluatedAt: run.evaluatedAt,
            summary: {
              rankingVersion: run.payload.summary.rankingVersion,
              staleGap: run.payload.summary.staleGap,
            },
            assistantRows: run.payload.assistantRows,
          };
    },
    async readUnits(runId, listingKeys) {
      const run = runs.find((candidate) => candidate.runId === runId);
      const wanted = new Set(listingKeys);
      return new Map(
        (run?.payload.units ?? [])
          .filter((unit) => wanted.has(unit.opportunity.key))
          .map((unit) => [unit.opportunity.key, unit]),
      );
    },
    async readEvidence(runId, listingKey) {
      const run = runs.find((candidate) => candidate.runId === runId);
      return run?.payload.evidence?.get(listingKey) ?? null;
    },
    async readHead() {
      const run = latest();
      return run === null
        ? null
        : {
            runId: run.runId,
            ruleVersion: REAL_ESTATE_EVALUATION_VERSION,
            evaluatedAt: run.evaluatedAt,
            publishedAt: run.publishedAt,
            inputVersions: run.inputVersions,
          };
    },
    async readVerdicts(runId) {
      const run = runs.find((candidate) => candidate.runId === runId);
      return new Map(
        (run?.payload.units ?? []).map((unit) => [
          unit.unitKey,
          { verdict: unit.verdict, passingSince: unit.passingSince },
        ]),
      );
    },
    async readInputVersions() {
      return versions;
    },
    async readLastSighting() {
      return lastSighting;
    },
    async publish(publication) {
      runs = [...runs, publication].slice(-EVALUATION_RUNS_KEPT);
    },
  };
}
