import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { evaluationTodayOf } from "@/modules/real-estate/application/evaluation-today";
import { readPortfolioView } from "@/modules/real-estate/application/portfolio-view";
import { readRecentPriceCuts } from "@/modules/real-estate/application/recent-price-cuts";
import { assistantRowsOf } from "@/modules/owner-mcp/application/properties-dataset";
import { syntheticProperties } from "@/modules/owner-mcp-evals/infrastructure/synthetic-properties";
import {
  EVALUATION_INPUT_TABLES,
  EVALUATION_RUNS_KEPT,
  type EvaluationPublication,
} from "@/modules/real-estate/application/evaluation-store";
import {
  evaluationContentHash,
  evaluationIndexOf,
  evaluationPayloadOf,
  opportunityReadingOf,
  REAL_ESTATE_EVALUATION_VERSION,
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
  const base = evaluationPayloadOf({
    evaluatedAt: NOW,
    market: houses.market,
    locations: houses.locations,
    opportunities: houses.opportunities(),
    directives: {},
    today: evaluationTodayOf({
      market: houses.market,
      theses: [],
      portfolio: readPortfolioView({ ...houses, portfolio: new Map() }),
      recentCuts: readRecentPriceCuts(houses),
    }),
    previous: new Map(),
  });
  payload = {
    ...base,
    assistantRows: assistantRowsOf(base, houses.model.rentals),
    evidence: new Map(
      base.units.slice(1).map((unit) => {
        const { key } = unit.opportunity;
        return [key, houses.model.evidenceOf!(key)!];
      }),
    ),
  };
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
    expect(await store.readToday()).toBeNull();
    expect(await store.readIndex()).toBeNull();
    expect(await store.readAssistantRows()).toBeNull();
    const first = publication(1);
    await store.publish(first);

    const head = await store.readHead();
    expect(head).toEqual({
      runId: first.runId,
      ruleVersion: REAL_ESTATE_EVALUATION_VERSION,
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
    const shape = (evaluation: Pick<EvaluationPayload, "summary" | "units">) =>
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

    // «Hoy» se lee aparte y entero.
    expect(await store.readToday()).toEqual({
      runId: first.runId,
      evaluatedAt: first.evaluatedAt,
      today: JSON.parse(JSON.stringify(payload.today)),
    });

    // El índice vuelve entero de la columna comprimida.
    expect(await store.readIndex()).toEqual({
      runId: first.runId,
      evaluatedAt: first.evaluatedAt,
      summary: JSON.parse(JSON.stringify(payload.summary)),
      index: JSON.parse(JSON.stringify(evaluationIndexOf(payload.units))),
    });
    // Las filas del asistente, enteras, con lo que arma la lectura de una casa.
    expect(await store.readAssistantRows()).toEqual({
      runId: first.runId,
      evaluatedAt: first.evaluatedAt,
      summary: {
        rankingVersion: payload.summary.rankingVersion,
        staleGap: payload.summary.staleGap,
      },
      assistantRows: JSON.parse(JSON.stringify(payload.assistantRows)),
    });
    // Y las filas de lo que se muestra, sólo esas.
    const shown = payload.units.slice(0, 3).map((unit) => unit.opportunity.key);
    const rows = await store.readUnits(first.runId, [...shown, "nadie.0"]);
    expect([...rows.keys()].sort()).toEqual([...shown].sort());
    expect(rows.get(shown[0]!)?.display).toEqual(payload.units[0]!.display);
    expect((await store.readUnits(first.runId, [])).size).toBe(0);

    const verdicts = await store.readVerdicts(first.runId);
    expect(verdicts.size).toBe(payload.units.length);
  });

  it("publishes each home's evidence apart, and says when there is none (F15-15)", async () => {
    const run = publication(1);
    await store.publish(run);
    const [without, home] = payload.units.map((unit) => unit.opportunity.key);
    expect(await store.readEvidence(run.runId, home!)).toEqual(
      JSON.parse(JSON.stringify(payload.evidence!.get(home!))),
    );
    expect(await store.readEvidence(run.runId, without!)).toBeNull();
    expect(await store.readEvidence(run.runId, "nadie.0")).toBeNull();
  });

  it("rolls 0091 back and reapplies it", async () => {
    const column = sql`select count(*)::int as n from information_schema.columns
      where table_name = 're_unit_evaluations' and column_name = 'evidence_brotli'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            readFileSync(
              "drizzle/rollback/0091_real_estate_unit_evidence.down.sql",
              "utf8",
            ).replace(/^(BEGIN|COMMIT);$/gm, ""),
          ),
        );
        expect(await transaction.execute(column)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0091_real_estate_unit_evidence.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(column)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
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

  it("rolls 0086 back and reapplies it", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const column = sql`select count(*)::int as n from information_schema.columns
      where table_name = 're_evaluation_runs' and column_name = 'assistant_brotli'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            strip(
              readFileSync(
                "drizzle/rollback/0086_real_estate_evaluation_assistant.down.sql",
                "utf8",
              ),
            ),
          ),
        );
        expect(await transaction.execute(column)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0086_real_estate_evaluation_assistant.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(column)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });

  it("rolls 0085 back and reapplies it", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const column = sql`select count(*)::int as n from information_schema.columns
      where table_name = 're_evaluation_runs' and column_name = 'index_brotli'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            strip(
              readFileSync(
                "drizzle/rollback/0085_real_estate_evaluation_index.down.sql",
                "utf8",
              ),
            ),
          ),
        );
        expect(await transaction.execute(column)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0085_real_estate_evaluation_index.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(column)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });

  it("rolls 0084 back and reapplies it", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const column = sql`select count(*)::int as n from information_schema.columns
      where table_name = 're_evaluation_runs' and column_name = 'today'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            strip(
              readFileSync(
                "drizzle/rollback/0084_real_estate_evaluation_today.down.sql",
                "utf8",
              ),
            ),
          ),
        );
        expect(await transaction.execute(column)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0084_real_estate_evaluation_today.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(column)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
