import "server-only";

import { desc, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { NotebookStore } from "@/modules/assistant-notebook/application/notebook-store";
import {
  ASSISTANT_NOTEBOOK_VERSION,
  noteEvidenceSchema,
  notePredictionSchema,
  NOTE_AUTHORS,
  NOTE_KINDS,
  type Note,
} from "@/modules/assistant-notebook/domain/assistant-notebook";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/** Espacio de los locks consultivos del cuaderno (ver los demás repositorios). */
const NOTEBOOK_LOCK_NAMESPACE = 20_595;

const kindOf = (value: string) => {
  const kind = NOTE_KINDS.find((item) => item === value);
  if (kind === undefined) throw new Error("Unknown stored note kind.");
  return kind;
};
const authorOf = (value: string) => {
  const author = NOTE_AUTHORS.find((item) => item === value);
  if (author === undefined) throw new Error("Unknown stored note author.");
  return author;
};

/**
 * El cuaderno en PostgreSQL (`F14-05`): cada nota se numera bajo un lock
 * consultivo y se inserta una vez; archivar es una fila nueva en
 * `assistant_note_archives`. Nada se actualiza ni se borra.
 */
export function createPostgresNotebookStore(database: Database): NotebookStore {
  const notes = schema.assistantNotes;
  const archives = schema.assistantNoteArchives;

  /** El último estado de archivo de cada nota que alguna vez se archivó. */
  const archivedNow = async (from: Pick<Database, "execute">) => {
    const rows = await from.execute<{ note_number: number; archived: boolean }>(
      sql`select distinct on (note_number) note_number, archived
          from assistant_note_archives
          order by note_number, revision desc`,
    );
    return new Map(rows.map((row) => [row.note_number, row.archived]));
  };

  return {
    async list() {
      const [rows, archived] = await Promise.all([
        database.select().from(notes).orderBy(desc(notes.noteNumber)),
        archivedNow(database),
      ]);
      return rows.map((row): Note => ({
        number: row.noteNumber,
        kind: kindOf(row.kind),
        subject: row.subject,
        author: authorOf(row.author),
        text: row.body,
        evidence: noteEvidenceSchema.array().parse(row.evidence),
        prediction:
          row.prediction === null
            ? null
            : notePredictionSchema.parse(row.prediction),
        writtenAt: row.writtenAt.toISOString(),
        archived: archived.get(row.noteNumber) ?? false,
      }));
    },

    append(draft, writtenAt) {
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${NOTEBOOK_LOCK_NAMESPACE}::int4, 0)`,
        );
        const [last] = await tx
          .select({ number: notes.noteNumber })
          .from(notes)
          .orderBy(desc(notes.noteNumber))
          .limit(1);
        const number = (last?.number ?? 0) + 1;
        await tx.insert(notes).values({
          noteNumber: number,
          ruleVersion: ASSISTANT_NOTEBOOK_VERSION,
          kind: draft.kind,
          subject: draft.subject,
          author: draft.author,
          body: draft.text,
          evidence: draft.evidence,
          prediction: draft.prediction,
          writtenAt: new Date(writtenAt),
        });
        return { ...draft, number, writtenAt, archived: false };
      });
    },

    setArchived(number, archived, recordedAt) {
      return database.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(${NOTEBOOK_LOCK_NAMESPACE}::int4, 0)`,
        );
        const [note] = await tx
          .select({ number: notes.noteNumber })
          .from(notes)
          .where(sql`${notes.noteNumber} = ${number}`);
        if (note === undefined) return "not_found" as const;
        const [last] = await tx
          .select({ revision: archives.revision, archived: archives.archived })
          .from(archives)
          .where(sql`${archives.noteNumber} = ${number}`)
          .orderBy(desc(archives.revision))
          .limit(1);
        if ((last?.archived ?? false) === archived) return "unchanged" as const;
        await tx.insert(archives).values({
          noteNumber: number,
          revision: (last?.revision ?? 0) + 1,
          archived,
          recordedAt: new Date(recordedAt),
        });
        return "recorded" as const;
      });
    },
  };
}
