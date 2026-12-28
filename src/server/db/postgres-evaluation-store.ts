import "server-only";

import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

import { and, asc, desc, eq, inArray, max, notInArray, sql } from "drizzle-orm";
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
  evaluationIndexOf,
  REAL_ESTATE_EVALUATION_VERSION,
  type AssistantRows,
  type EvaluationIndex,
  type EvaluationSummary,
  type UnitEvaluation,
} from "@/modules/real-estate/application/real-estate-evaluation";
import {
  packBestUse,
  packIndexBestUse,
  unpackBestUse,
  unpackIndexBestUse,
  type PackedIndexBestUse,
  type LeanBestUse,
  type PackedBestUse,
} from "@/modules/real-estate/domain/best-use";
import type { UnitEvidence } from "@/modules/real-estate/application/unit-evidence";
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

/**
 * El índice viaja comprimido (`F15-03`): 1.248 casas son ~800 KB de JSON y
 * ~95 KB en brotli. Lo que se cobra es la transferencia, no el CPU.
 */
export function compressIndex(index: EvaluationIndex): string {
  const packedIndex = {
    ...index,
    entries: index.entries.map((entry) => {
      const { bestUse } = entry.opportunity;
      return {
        ...entry,
        opportunity: {
          ...entry.opportunity,
          bestUse: bestUse === null ? null : packIndexBestUse(bestUse),
        },
      };
    }),
  };
  return compressed(packedIndex);
}

export function decompressIndex(stored: string): EvaluationIndex {
  const packedIndex = decompressed(stored) as {
    entries: (Omit<EvaluationIndex["entries"][number], "opportunity"> & {
      opportunity: { bestUse: PackedIndexBestUse | null };
    })[];
  };
  return {
    ...packedIndex,
    entries: packedIndex.entries.map((entry) => {
      const { bestUse } = entry.opportunity;
      return {
        ...entry,
        opportunity: {
          ...entry.opportunity,
          bestUse: bestUse === null ? null : unpackIndexBestUse(bestUse),
        },
      };
    }),
  } as unknown as EvaluationIndex;
}

/**
 * Calidad del brotli de la evidencia: son miles de textos cortos por corrida,
 * y al máximo tardaría varios segundos para ahorrar unos bytes.
 */
const EVIDENCE_QUALITY = 6;

function compressed(value: unknown, quality = 11): string {
  return brotliCompressSync(Buffer.from(JSON.stringify(value), "utf8"), {
    params: { [constants.BROTLI_PARAM_QUALITY]: quality },
  }).toString("base64");
}

function decompressed(stored: string): unknown {
  return JSON.parse(
    brotliDecompressSync(Buffer.from(stored, "base64")).toString("utf8"),
  );
}

function unitOf(row: {
  unitKey: string;
  verdict: string;
  passingSince: Date | null;
  reading: unknown;
}): UnitEvaluation {
  const reading = unpacked(row.reading);
  return {
    unitKey: row.unitKey,
    opportunity: reading.opportunity,
    display: reading.display,
    verdict: row.verdict as ListingVerdict,
    passingSince: row.passingSince?.toISOString() ?? null,
  };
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
        units: rows.map(unitOf),
      };
    },

    async readIndex() {
      const [run] = await database
        .select({
          runId: runs.runId,
          evaluatedAt: runs.evaluatedAt,
          summary: runs.summary,
          index: runs.indexBrotli,
        })
        .from(runs)
        .orderBy(desc(runs.publishedAt))
        .limit(1);
      if (run === undefined || run.index === null) return null;
      return {
        runId: run.runId,
        evaluatedAt: run.evaluatedAt.toISOString(),
        summary: run.summary as EvaluationSummary,
        index: decompressIndex(run.index),
      };
    },

    async readAssistantRows() {
      const [run] = await database
        .select({
          runId: runs.runId,
          evaluatedAt: runs.evaluatedAt,
          rankingVersion: sql<string>`${runs.summary}->>'rankingVersion'`,
          staleGap: sql<unknown>`${runs.summary}->'staleGap'`,
          assistant: runs.assistantBrotli,
        })
        .from(runs)
        .orderBy(desc(runs.publishedAt))
        .limit(1);
      if (run === undefined || run.assistant === null) return null;
      return {
        runId: run.runId,
        evaluatedAt: run.evaluatedAt.toISOString(),
        summary: {
          rankingVersion:
            run.rankingVersion as EvaluationSummary["rankingVersion"],
          staleGap: run.staleGap as EvaluationSummary["staleGap"],
        },
        assistantRows: decompressed(run.assistant) as AssistantRows,
      };
    },

    async readUnits(runId, listingKeys) {
      if (listingKeys.length === 0) return new Map();
      const rows = await database
        .select({
          unitKey: units.unitKey,
          listingKey: units.listingKey,
          verdict: units.verdict,
          passingSince: units.passingSince,
          reading: units.reading,
        })
        .from(units)
        .where(
          and(
            eq(units.runId, runId),
            inArray(units.listingKey, [...listingKeys]),
          ),
        );
      return new Map(rows.map((row) => [row.listingKey, unitOf(row)]));
    },

    async readEvidence(runId, listingKey) {
      const [row] = await database
        .select({ evidence: units.evidenceBrotli })
        .from(units)
        .where(and(eq(units.runId, runId), eq(units.listingKey, listingKey)))
        .limit(1);
      return row === undefined || row.evidence === null
        ? null
        : (decompressed(row.evidence) as UnitEvidence);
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
          indexBrotli: compressIndex(
            evaluationIndexOf(payload.units, payload.barrioPrices),
          ),
          assistantBrotli:
            payload.assistantRows === undefined
              ? null
              : compressed(payload.assistantRows),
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
                const evidence = payload.evidence?.get(unit.opportunity.key);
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
                  evidenceBrotli:
                    evidence === undefined
                      ? null
                      : compressed(evidence, EVIDENCE_QUALITY),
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
