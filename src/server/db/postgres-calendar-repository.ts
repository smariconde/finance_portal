import "server-only";

import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { computeContentHash } from "@/modules/ingestion/domain/content-hash";
import {
  computeIdempotencyKey,
  ingestionRunSchema,
} from "@/modules/ingestion/domain/ingestion-run";
import {
  calendarAsKnown,
  type CalendarHistoryRevision,
} from "@/modules/market-calendar/domain/calendar-as-known";
import {
  calendarEventSchema,
  type CalendarEvent,
  type CalendarRevision,
} from "@/modules/market-calendar/domain/calendar-publication";

import { toIngestionRunRow } from "./postgres-ingestion-run-repository";
import * as schema from "./schema";

const { calendarEventRevisions: revisions, ingestionRuns: runs } = schema;

export type CalendarCapture = {
  readonly runId: string;
  readonly sourceId: string;
  readonly datasetId: string;
  readonly parserVersion: string;
  readonly day: string;
  readonly startedAt: string;
  readonly observedAt: string;
  readonly recordedAt: string;
};

type RevisionRow = { readonly key: string; readonly event: CalendarEvent };

export type CalendarSnapshot = {
  readonly observedAt: string | null;
  readonly events: readonly CalendarRevision[];
};

/** What a calendar read needs: the whole history and the latest capture. */
export type CalendarReader = {
  readonly readHistory: (
    datasetId: string,
  ) => Promise<readonly CalendarHistoryRevision[]>;
  readonly readObservedAt: (
    datasetId: string,
    knownAt: string,
  ) => Promise<string | null>;
};

/** The calendar as known at a cutoff, from a reader cached or not. */
export async function readCalendarAsKnown(
  reader: CalendarReader,
  datasetId: string,
  knownAt: string,
): Promise<CalendarSnapshot> {
  const [observedAt, history] = await Promise.all([
    reader.readObservedAt(datasetId, knownAt),
    reader.readHistory(datasetId),
  ]);
  return { observedAt, events: calendarAsKnown(history, knownAt) };
}

export function createPostgresCalendarRepository(
  db: PostgresJsDatabase<typeof schema>,
) {
  const repository = {
    async record(
      capture: CalendarCapture,
      events: readonly RevisionRow[],
    ): Promise<string> {
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(1202, hashtext(${capture.datasetId}))`,
        );
        const idempotencyKey = computeIdempotencyKey({
          ...capture,
          requestedAsOf: capture.day,
          cursor: null,
        });
        const [existing] = await tx
          .select({ id: runs.runId })
          .from(runs)
          .where(eq(runs.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existing) return existing.id;

        const latest = await tx
          .selectDistinctOn([revisions.eventKey], {
            eventKey: revisions.eventKey,
            revision: revisions.revision,
            event: revisions.event,
          })
          .from(revisions)
          .innerJoin(runs, eq(runs.runId, revisions.runId))
          .where(eq(runs.datasetId, capture.datasetId))
          .orderBy(revisions.eventKey, desc(revisions.revision));
        const byKey = new Map(latest.map((row) => [row.eventKey, row]));
        const changes = events.flatMap(({ key, event }) => {
          const prior = byKey.get(key);
          return prior &&
            computeContentHash(prior.event) === computeContentHash(event)
            ? []
            : [
                {
                  eventKey: key,
                  event,
                  revision: (prior?.revision ?? 0) + 1,
                  runId: capture.runId,
                },
              ];
        });
        const run = ingestionRunSchema.parse({
          ...capture,
          idempotencyKey,
          requestedAsOf: capture.day,
          cursor: null,
          nextCursor: null,
          status: events.length === 0 ? "empty" : "succeeded",
          finishedAt: capture.observedAt,
          failure: null,
          counts: {
            fetched: events.length,
            accepted: events.length,
            rejected: 0,
            duplicate: 0,
          },
          contentHash: computeContentHash(events),
          qualityFlags: changes.length === 0 ? ["unchanged_calendar"] : [],
          replayOfRunId: null,
        });
        await tx.insert(runs).values(toIngestionRunRow(run));
        for (let offset = 0; offset < changes.length; offset += 1000) {
          await tx
            .insert(revisions)
            .values(changes.slice(offset, offset + 1000));
        }
        return run.runId;
      });
    },

    /**
     * Every revision of a dataset from a published run, with the run's
     * instants (`F10-14`, ADR 0090). The read cache keeps it per data version
     * and `calendarAsKnown` applies the request's cutoff in memory. A run's
     * status and instants never change once written.
     */
    async readHistory(datasetId: string): Promise<CalendarHistoryRevision[]> {
      const rows = await db
        .select({
          key: revisions.eventKey,
          revision: revisions.revision,
          event: revisions.event,
          recordedAt: runs.recordedAt,
          finishedAt: runs.finishedAt,
        })
        .from(revisions)
        .innerJoin(runs, eq(runs.runId, revisions.runId))
        .where(
          and(
            eq(runs.datasetId, datasetId),
            inArray(runs.status, ["succeeded", "empty"]),
          ),
        );
      return rows.map((row) => ({
        key: row.key,
        revision: row.revision,
        event: calendarEventSchema.parse(row.event),
        recordedAt: row.recordedAt.toISOString(),
        finishedAt: row.finishedAt?.toISOString() ?? null,
      }));
    },

    /** When the latest capture known at the cutoff finished: one row. */
    async readObservedAt(
      datasetId: string,
      knownAt: string,
    ): Promise<string | null> {
      const cutoff = new Date(knownAt);
      const [capture] = await db
        .select({ observedAt: runs.finishedAt })
        .from(runs)
        .where(
          and(
            eq(runs.datasetId, datasetId),
            lte(runs.recordedAt, cutoff),
            lte(runs.finishedAt, cutoff),
            inArray(runs.status, ["succeeded", "empty"]),
          ),
        )
        .orderBy(desc(runs.recordedAt))
        .limit(1);
      return capture?.observedAt?.toISOString() ?? null;
    },

    /** Current effective calendar read with an explicit as-known cutoff. */
    async read(datasetId: string, knownAt: string): Promise<CalendarSnapshot> {
      return readCalendarAsKnown(repository, datasetId, knownAt);
    },
  };
  return repository;
}
