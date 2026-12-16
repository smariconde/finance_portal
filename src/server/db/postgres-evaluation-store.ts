import "server-only";

import { asc, desc, eq, max, notInArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { computeContentHash } from "@/modules/ingestion/domain/content-hash";
import {
  computeIdempotencyKey,
  ingestionRunSchema,
} from "@/modules/ingestion/domain/ingestion-run";
import {
  EVALUATION_INPUT_TABLES,
  EVALUATION_RUNS_KEPT,
  type EvaluationInputVersions,
  type EvaluationStore,
} from "@/modules/real-estate/application/evaluation-store";
import {
  REAL_ESTATE_EVALUATION_VERSION,
  type EvaluationSummary,
  type UnitEvaluation,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  packBestUse,
  unpackBestUse,
  type LeanBestUse,
  type PackedBestUse,
} from "@/modules/real-estate/domain/best-use";
import type { EvaluationToday } from "@/modules/real-estate/application/evaluation-today";
import type { ListingVerdict } from "@/modules/real-estate/domain/best-use-verdict";

import { readDataVersions } from "./postgres-data-versions";
import { toIngestionRunRow } from "./postgres-ingestion-run-repository";
import type { getRuntimeDatabase } from "./runtime-client";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/** Espacio de los locks consultivos de esta tabla (ver los demás repositorios). */
const EVALUATION_LOCK_NAMESPACE = 20_596;
/** Filas por `insert`: 1.242 casas son tres sentencias. */
const INSERT_BATCH = 500;

type StoredReading = Pick<UnitEvaluation, "opportunity" | "display">;

/** La fila guarda el mejor uso sin `best` ni `second` (`packBestUse`). */
function packed(reading: StoredReading): unknown {
  const { bestUse } = reading.opportunity;
  return {
    ...reading,
    opportunity: {
      ...reading.opportunity,
      bestUse: bestUse === null ? null : packBestUse(bestUse),
    },
  };
}

function unpacked(value: unknown): StoredReading {
  const reading = value as StoredReading & {
    opportunity: { bestUse: PackedBestUse | null };
  };
  const bestUse: LeanBestUse | null =
    reading.opportunity.bestUse === null
      ? null
      : unpackBestUse(reading.opportunity.bestUse);
  return {
    display: reading.display,
    opportunity: { ...reading.opportunity, bestUse },
  } as StoredReading;
}

function versionsOf(value: unknown): EvaluationInputVersions {
  const record = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    EVALUATION_INPUT_TABLES.map((table) => {
      const version = record[table];
      return [table, typeof version === "number" ? version : null];
    }),
  ) as EvaluationInputVersions;
}

export function createPostgresEvaluationStore(
  database: Database,
): EvaluationStore {
  const runs = schema.reEvaluationRuns;
  const units = schema.reUnitEvaluations;

  const head = async () => {
    const [row] = await database
      .select({
        runId: runs.runId,
        ruleVersion: runs.ruleVersion,
        evaluatedAt: runs.evaluatedAt,
        publishedAt: runs.publishedAt,
        inputVersions: runs.inputVersions,
      })
      .from(runs)
      .orderBy(desc(runs.publishedAt))
      .limit(1);
    return row;
  };

  return {
    async readHead() {
      const row = await head();
      return row === undefined
        ? null
        : {
            runId: row.runId,
            ruleVersion: row.ruleVersion,
            evaluatedAt: row.evaluatedAt.toISOString(),
            publishedAt: row.publishedAt.toISOString(),
            inputVersions: versionsOf(row.inputVersions),
          };
    },

    async readToday() {
      // Sólo la columna de «Hoy» de la última corrida: unos KB.
      const [run] = await database
        .select({
          runId: runs.runId,
          evaluatedAt: runs.evaluatedAt,
          today: runs.today,
        })
        .from(runs)
        .orderBy(desc(runs.publishedAt))
        .limit(1);
      if (run === undefined || run.today === null) return null;
      return {
        runId: run.runId,
        evaluatedAt: run.evaluatedAt.toISOString(),
        today: run.today as EvaluationToday,
      };
    },

    async readLatest() {
      const [run] = await database
        .select({
          runId: runs.runId,
          evaluatedAt: runs.evaluatedAt,
          contentHash: runs.contentHash,
          summary: runs.summary,
        })
        .from(runs)
        .orderBy(desc(runs.publishedAt))
        .limit(1);
      if (run === undefined) return null;
      // Sólo lo que la lista muestra: las columnas sueltas son para filtrar
      // en SQL y la lectura las trae dentro del `jsonb`.
      const rows = await database
        .select({
          unitKey: units.unitKey,
          verdict: units.verdict,
          passingSince: units.passingSince,
          reading: units.reading,
        })
        .from(units)
        .where(eq(units.runId, run.runId))
        .orderBy(asc(units.ordinal));
      return {
        runId: run.runId,
        evaluatedAt: run.evaluatedAt.toISOString(),
        inputHash: run.contentHash,
        summary: run.summary as EvaluationSummary,
        units: rows.map((row) => {
          const reading = unpacked(row.reading);
          return {
            unitKey: row.unitKey,
            opportunity: reading.opportunity,
            display: reading.display,
            verdict: row.verdict as ListingVerdict,
            passingSince: row.passingSince?.toISOString() ?? null,
          };
        }),
      };
    },

    async readVerdicts(runId) {
      const rows = await database
        .select({
          unitKey: units.unitKey,
          verdict: units.verdict,
          passingSince: units.passingSince,
        })
        .from(units)
        .where(eq(units.runId, runId));
      return new Map(
        rows.map((row) => [
          row.unitKey,
          {
            verdict: row.verdict as ListingVerdict,
            passingSince: row.passingSince?.toISOString() ?? null,
          },
        ]),
      );
    },

    async readInputVersions() {
      const versions = await readDataVersions(
        database as ReturnType<typeof getRuntimeDatabase>,
        EVALUATION_INPUT_TABLES,
      );
      return Object.fromEntries(
        EVALUATION_INPUT_TABLES.map((table) => [
          table,
          versions.get(table) ?? null,
        ]),
      ) as EvaluationInputVersions;
    },

    async readLastSighting() {
      const [row] = await database
        .select({ at: max(schema.reListings.lastSeenAt) })
        .from(schema.reListings);
      return row?.at?.toISOString() ?? null;
    },

    async publish(publication) {
      const { payload } = publication;
      const run = ingestionRunSchema.parse({
        runId: publication.ingestionRun.runId,
        sourceId: publication.ingestionRun.sourceId,
        datasetId: publication.ingestionRun.datasetId,
        parserVersion: REAL_ESTATE_EVALUATION_VERSION,
        idempotencyKey: computeIdempotencyKey({
          sourceId: publication.ingestionRun.sourceId,
          datasetId: publication.ingestionRun.datasetId,
          parserVersion: REAL_ESTATE_EVALUATION_VERSION,
          requestedAsOf: publication.evaluatedAt.slice(0, 10),
          cursor: null,
          subjectKey: "market",
          documentVersion: computeContentHash({
            content: publication.contentHash,
            evaluatedAt: publication.evaluatedAt,
          }),
        }),
        requestedAsOf: publication.evaluatedAt.slice(0, 10),
        cursor: null,
        nextCursor: null,
        subjectKey: "market",
        status: payload.units.length === 0 ? "empty" : "succeeded",
        startedAt: publication.ingestionRun.startedAt,
        finishedAt: publication.publishedAt,
        counts: {
          fetched: payload.units.length,
          accepted: payload.units.length,
          rejected: 0,
          duplicate: 0,
        },
        contentHash: publication.contentHash,
        failure: null,
        qualityFlags: [],
        replayOfRunId: null,
        recordedAt: publication.publishedAt,
      });

      await database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${EVALUATION_LOCK_NAMESPACE}, 0)`,
        );
        await tx.insert(schema.ingestionRuns).values(toIngestionRunRow(run));
        await tx.insert(runs).values({
          runId: publication.runId,
          ingestionRunId: run.runId,
          ruleVersion: REAL_ESTATE_EVALUATION_VERSION,
          evaluatedAt: new Date(publication.evaluatedAt),
          publishedAt: new Date(publication.publishedAt),
          contentHash: publication.contentHash,
          inputVersions: publication.inputVersions,
          summary: payload.summary,
          unitCount: payload.units.length,
          today: payload.today,
        });
        for (let start = 0; start < payload.units.length; start += INSERT_BATCH)
          await tx.insert(units).values(
            payload.units
              .slice(start, start + INSERT_BATCH)
              .map((unit, index) => {
                const best = unit.opportunity.bestUse?.best ?? null;
                const reading = packed({
                  opportunity: unit.opportunity,
                  display: unit.display,
                });
                return {
                  runId: publication.runId,
                  unitKey: unit.unitKey,
                  listingKey: unit.opportunity.key,
                  ordinal: start + index,
                  verdict: unit.verdict,
                  bestKind: best === null ? null : best.kind,
                  margin: best === null ? null : best.margin,
                  priceUsd: unit.opportunity.priceUsd,
                  passingSince:
                    unit.passingSince === null
                      ? null
                      : new Date(unit.passingSince),
                  reading,
                };
              }),
          );
        const kept = tx
          .select({ runId: runs.runId })
          .from(runs)
          .orderBy(desc(runs.publishedAt))
          .limit(EVALUATION_RUNS_KEPT);
        await tx.delete(runs).where(notInArray(runs.runId, kept));
      });
    },
  };
}
