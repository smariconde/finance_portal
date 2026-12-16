import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { syntheticProperties } from "@/modules/owner-mcp-evals/infrastructure/synthetic-properties";
import {
  EVALUATION_INPUT_TABLES,
  EVALUATION_RUNS_KEPT,
  type EvaluationPublication,
} from "@/modules/real-estate/application/evaluation-store";
import {
  evaluationContentHash,
  evaluationPayloadOf,
  opportunityReadingOf,
  type EvaluationPayload,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  EVALUATION_DATASET_ID,
  EVALUATION_SOURCE_ID,
} from "@/modules/real-estate/application/real-estate-evaluation-job";
import { opportunityVerdict } from "@/modules/real-estate/domain/opportunity-ranking";
import { createPostgresEvaluationStore } from "@/server/db/postgres-evaluation-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const store = createPostgresEvaluationStore(database);
const NOW = "2026-12-01T12:00:00.000Z";

let payload: EvaluationPayload;

beforeAll(async () => {
  const houses = await syntheticProperties(NOW);
  payload = evaluationPayloadOf({
    evaluatedAt: NOW,
    market: houses.market,
    locations: houses.locations,
    opportunities: houses.opportunities(),
    directives: {},
    previous: new Map(),
  });
});

async function clean() {
  await database.delete(schema.reEvaluationRuns);
  await database
    .delete(schema.ingestionRuns)
    .where(eq(schema.ingestionRuns.sourceId, EVALUATION_SOURCE_ID));
}

beforeEach(clean);
afterAll(async () => {
  await clean();
  await client.end();
});

function publication(minute: number): EvaluationPublication {
  const at = new Date(Date.parse(NOW) + minute * 60_000).toISOString();
  return {
    runId: randomUUID(),
    evaluatedAt: at,
    publishedAt: at,
    inputVersions: Object.fromEntries(
      EVALUATION_INPUT_TABLES.map((table) => [table, minute]),
    ) as EvaluationPublication["inputVersions"],
    payload,
    contentHash: evaluationContentHash(payload),
    ingestionRun: {
      runId: randomUUID(),
      sourceId: EVALUATION_SOURCE_ID,
      datasetId: EVALUATION_DATASET_ID,
      startedAt: at,
    },
  };
}

describe("PostgreSQL real-estate evaluation runs (F15-03, migration 0083)", () => {
  it("starts empty and reads back the published run in its order", async () => {
    expect(await store.readLatest()).toBeNull();
    expect(await store.readHead()).toBeNull();
    const first = publication(1);
    await store.publish(first);

    const head = await store.readHead();
    expect(head).toEqual({
      runId: first.runId,
      evaluatedAt: first.evaluatedAt,
      publishedAt: first.publishedAt,
      inputVersions: first.inputVersions,
    });
    const latest = await store.readLatest();
    expect(latest?.runId).toBe(first.runId);
    expect(latest?.units.map((unit) => unit.unitKey)).toEqual(
      payload.units.map((unit) => unit.unitKey),
    );
    // Lo guardado y desempacado lee igual que lo publicado.
    const shape = (evaluation: EvaluationPayload) =>
      [
        ...opportunityReadingOf(evaluation, null).ranked,
        ...opportunityReadingOf(evaluation, null).unranked,
      ].map((item) => ({
        key: item.key,
        verdict: opportunityVerdict(item),
        best: item.bestUse?.best ?? null,
        second: item.bestUse?.second ?? null,
      }));
    expect(shape(latest!)).toEqual(shape(payload));
    expect(latest?.units.map((unit) => unit.display)).toEqual(
      payload.units.map((unit) => unit.display),
    );

    const verdicts = await store.readVerdicts(first.runId);
    expect(verdicts.size).toBe(payload.units.length);
  });

  it("records an ingestion run for the job and keeps only the last seven runs", async () => {
    for (let minute = 1; minute <= EVALUATION_RUNS_KEPT + 2; minute += 1)
      await store.publish(publication(minute));
    const [{ count }] = await database
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.reEvaluationRuns);
    expect(count).toBe(EVALUATION_RUNS_KEPT);
    const [{ units }] = await database
      .select({ units: sql<number>`count(*)::int` })
      .from(schema.reUnitEvaluations);
    expect(units).toBe(EVALUATION_RUNS_KEPT * payload.units.length);
    const ingested = await database
      .select({ id: schema.ingestionRuns.runId })
      .from(schema.ingestionRuns)
      .where(eq(schema.ingestionRuns.sourceId, EVALUATION_SOURCE_ID));
    expect(ingested).toHaveLength(EVALUATION_RUNS_KEPT + 2);
    expect((await store.readHead())?.evaluatedAt).toBe(
      publication(EVALUATION_RUNS_KEPT + 2).evaluatedAt,
    );
  });

  it("publishes nothing when a row is refused", async () => {
    const broken = publication(1);
    const bad: EvaluationPublication = {
      ...broken,
      payload: {
        ...payload,
        units: [
          ...payload.units,
          { ...payload.units[0]!, verdict: "cheap" as never },
        ],
      },
    };
    await expect(store.publish(bad)).rejects.toThrow();
    expect(await store.readHead()).toBeNull();
  });

  it("reads the version of every input table", async () => {
    const versions = await store.readInputVersions();
    expect(Object.keys(versions).sort()).toEqual(
      [...EVALUATION_INPUT_TABLES].sort(),
    );
  });
});
