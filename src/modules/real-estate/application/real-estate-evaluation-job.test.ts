import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createInMemoryIngestionJobStore } from "@/modules/ingestion/infrastructure/in-memory-ingestion-job-store";
import { createInMemorySourceBudgetStore } from "@/modules/ingestion/infrastructure/in-memory-source-budget-store";

import {
  createInMemoryEvaluationStore,
  NO_INPUT_VERSIONS,
} from "../infrastructure/in-memory-evaluation-store";
import type { EvaluationPayload } from "./real-estate-evaluation";
import { REAL_ESTATE_EVALUATION_VERSION } from "./real-estate-evaluation";
import {
  createEvaluationExecutor,
  ensureEvaluation,
  EVALUATION_SOURCE_ID,
} from "./real-estate-evaluation-job";

const NOW = "2026-12-16T15:00:00.000Z";
const MOVED = { ...NO_INPUT_VERSIONS, re_listings: 2 };

const EMPTY_PAYLOAD: EvaluationPayload = {
  summary: {
    version: REAL_ESTATE_EVALUATION_VERSION,
    rankingVersion: "opportunity-ranking-1.7.0" as never,
    staleGap: null as never,
    coverageStart: null,
    listingCount: 0,
    barrios: [],
    directives: {},
  },
  units: [],
  today: {
    theses: [],
    portfolio: {
      version: "portfolio-view-1.0.0" as never,
      rows: [],
      counts: {} as never,
    },
    recentCuts: [],
    listings: {},
    cuts: {},
  },
};

function setup(limit = 24) {
  const jobs = createInMemoryIngestionJobStore({ newId: randomUUID });
  const store = createInMemoryEvaluationStore();
  const budgets = createInMemorySourceBudgetStore({
    [EVALUATION_SOURCE_ID]: limit,
  });
  const executor = createEvaluationExecutor({
    store,
    budgets,
    evaluate: async () => EMPTY_PAYLOAD,
    now: () => NOW,
    newId: randomUUID,
  });
  return {
    jobs,
    store,
    budgets,
    executor,
    plan: (trigger: "surface_open" | "owner_change" | "sweep_end", now = NOW) =>
      ensureEvaluation(trigger, { jobs, store, budgets, now: () => now }),
  };
}

async function publishOnce(context: ReturnType<typeof setup>) {
  await context.executor({} as never, {} as never);
}

describe("real-estate-evaluation-1.0.0: cuándo se evalúa", () => {
  it("sin ninguna corrida encola una aunque el barrido esté en curso", async () => {
    const context = setup();
    context.store.setLastSighting(NOW);
    const planned = await context.plan("surface_open");
    expect(planned).toEqual({ status: { state: "running" }, runWorker: true });
  });

  it("con las mismas versiones que la última corrida está al día y no gasta", async () => {
    const context = setup();
    await publishOnce(context);
    const planned = await context.plan("surface_open");
    expect(planned.status).toEqual({ state: "fresh" });
    expect(
      await context.jobs.listJobs({ statuses: ["open"], limit: 5 }),
    ).toEqual([]);
  });

  it("al abrir espera 15 minutos quieto el barrido; una decisión del owner no espera", async () => {
    const context = setup();
    await publishOnce(context);
    context.store.setVersions(MOVED);
    context.store.setLastSighting("2026-12-16T14:50:00.000Z");
    expect((await context.plan("surface_open")).status).toEqual({
      state: "settling",
    });
    expect((await context.plan("owner_change")).status).toEqual({
      state: "running",
    });
  });

  it("pasados 15 minutos del último avistaje encola", async () => {
    const context = setup();
    await publishOnce(context);
    context.store.setVersions(MOVED);
    context.store.setLastSighting("2026-12-16T14:44:59.000Z");
    expect((await context.plan("surface_open")).status).toEqual({
      state: "running",
    });
  });

  it("una corrida de otra versión se rehace aunque nada cambió y sin esperar al barrido", async () => {
    const context = setup();
    await publishOnce(context);
    context.store.setLastSighting(NOW);
    const head = (await context.store.readHead())!;
    const planned = await ensureEvaluation("surface_open", {
      jobs: context.jobs,
      store: {
        ...context.store,
        readHead: async () => ({
          ...head,
          ruleVersion: "real-estate-evaluation-1.0.0",
        }),
      },
      budgets: context.budgets,
      now: () => NOW,
    });
    expect(planned.status).toEqual({ state: "running" });
  });

  it("con un job abierto no encola otro", async () => {
    const context = setup();
    await context.plan("owner_change");
    expect(await context.plan("owner_change")).toEqual({
      status: { state: "running" },
      runWorker: true,
    });
    const open = await context.jobs.listJobs({ statuses: ["open"], limit: 5 });
    expect(open).toHaveLength(1);
  });

  it("con el tope del día gastado queda bloqueada y dice cuándo sigue", async () => {
    const context = setup(1);
    await publishOnce(context);
    context.store.setVersions(MOVED);
    const planned = await context.plan("owner_change");
    expect(planned.runWorker).toBe(false);
    expect(planned.status).toMatchObject({
      state: "blocked",
      reason: "daily_budget_exhausted",
    });
  });
});

describe("real-estate-evaluation-1.0.0: el ejecutor", () => {
  it("publica con las versiones leídas antes del mercado y cierra con su corrida", async () => {
    const context = setup();
    context.store.setVersions(MOVED);
    const outcome = await context.executor({} as never, {} as never);
    expect(outcome).toMatchObject({ kind: "ingested" });
    const [run] = context.store.runs();
    expect(run?.inputVersions).toEqual(MOVED);
    expect(run?.ingestionRun.sourceId).toBe(EVALUATION_SOURCE_ID);
    expect(outcome).toMatchObject({ ingestionRunId: run?.ingestionRun.runId });
  });

  it("sin cuota no publica", async () => {
    const context = setup(0);
    const outcome = await context.executor({} as never, {} as never);
    expect(outcome).toMatchObject({ kind: "source_signal" });
    expect(context.store.runs()).toHaveLength(0);
  });

  it("guarda las últimas siete corridas", async () => {
    const context = setup();
    for (let index = 0; index < 9; index += 1) await publishOnce(context);
    expect(context.store.runs()).toHaveLength(7);
  });

  it("después de publicar corre las alertas con la corrida, y si fallan la corrida queda", async () => {
    const context = setup();
    const seen: string[] = [];
    const executor = createEvaluationExecutor({
      store: context.store,
      budgets: context.budgets,
      evaluate: async () => EMPTY_PAYLOAD,
      now: () => NOW,
      newId: randomUUID,
      afterPublish: async (run) => {
        seen.push(run.runId);
        throw new Error("telegram down");
      },
    });
    const outcome = await executor({} as never, {} as never);
    expect(outcome).toMatchObject({ kind: "ingested" });
    const [run] = context.store.runs();
    expect(seen).toEqual([run?.runId]);
  });
});

describe("real-estate-evaluation: fin del barrido (F15-04)", () => {
  it("la extensión que terminó su barrido no espera los 15 minutos quietos", async () => {
    const context = setup();
    await publishOnce(context);
    context.store.setVersions(MOVED);
    context.store.setLastSighting(NOW);
    expect(await context.plan("surface_open")).toEqual({
      status: { state: "settling" },
      runWorker: false,
    });
    expect(await context.plan("sweep_end")).toEqual({
      status: { state: "running" },
      runWorker: true,
    });
  });
});
