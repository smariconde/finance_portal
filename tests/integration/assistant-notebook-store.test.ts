import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { NoteDraft } from "@/modules/assistant-notebook/domain/assistant-notebook";
import { createPostgresNotebookStore } from "@/server/db/postgres-assistant-notebook-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const store = createPostgresNotebookStore(database);
const AT = "2026-12-09T12:00:00.000Z";

const hypothesis: NoteDraft = {
  kind: "hypothesis",
  subject: "company:NORX",
  text: "El precio sigue arriba.\nSegunda línea.",
  evidence: [
    {
      ref: "company:NORX",
      field: "priceToValue",
      value: "1.31",
      asOf: "2026-11-01",
    },
  ],
  author: "assistant",
  prediction: {
    field: "companies.priceToValue",
    operator: "above",
    value: "1.2",
    dueOn: "2026-11-15",
  },
};
const decision: NoteDraft = {
  kind: "decision",
  subject: "property:remax-ar.SYN-H035",
  text: "Ofrecer hasta 148500 dólares.",
  evidence: [],
  author: "owner",
  prediction: null,
};

const up = readFileSync("drizzle/0080_assistant_notebook.sql", "utf8");
const rollbackBody = readFileSync(
  "drizzle/rollback/0080_assistant_notebook.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

const empty = async () => {
  await database.delete(schema.assistantNoteArchives);
  await database.delete(schema.assistantNotes);
};
beforeEach(empty);
afterAll(async () => {
  await empty();
  await client.end();
});

describe("PostgreSQL assistant notebook (F14-05, migration 0080)", () => {
  it("numbers notes in order and reads them back as written", async () => {
    expect(await store.list()).toEqual([]);
    expect(await store.append(hypothesis, AT)).toMatchObject({ number: 1 });
    expect(await store.append(decision, AT)).toMatchObject({ number: 2 });
    expect(await store.list()).toEqual([
      { ...decision, number: 2, writtenAt: AT, archived: false },
      { ...hypothesis, number: 1, writtenAt: AT, archived: false },
    ]);
  });

  it("gives concurrent writers distinct numbers", async () => {
    const notes = await Promise.all(
      [1, 2, 3, 4].map((index) =>
        store.append({ ...decision, text: `Nota ${index}` }, AT),
      ),
    );
    expect(notes.map(({ number }) => number).toSorted()).toEqual([1, 2, 3, 4]);
  });

  it("archives and restores by appending rows, never updating", async () => {
    await store.append(decision, AT);
    expect(await store.setArchived(1, false, AT)).toBe("unchanged");
    expect(await store.setArchived(1, true, AT)).toBe("recorded");
    expect(await store.setArchived(1, true, AT)).toBe("unchanged");
    expect((await store.list())[0]!.archived).toBe(true);
    expect(await store.setArchived(1, false, AT)).toBe("recorded");
    expect((await store.list())[0]!.archived).toBe(false);
    expect(await store.setArchived(9, true, AT)).toBe("not_found");
    const rows = await database.select().from(schema.assistantNoteArchives);
    expect(rows.map(({ revision, archived }) => [revision, archived])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it("refuses rows the schema would refuse", async () => {
    const insert = (values: string) =>
      client.unsafe(
        `insert into assistant_notes (note_number, rule_version, kind, subject, author, body, evidence, prediction, written_at)
          values ${values}`,
      );
    await expect(
      insert(`(1, 'x', 'rumor', 'topic:a', 'owner', 'x', '[]', null, now())`),
    ).rejects.toThrow(/assistant_notes_kind_check/u);
    await expect(
      insert(
        `(1, 'x', 'observation', 'topic:a', 'owner', '', '[]', null, now())`,
      ),
    ).rejects.toThrow(/assistant_notes_body_check/u);
    await expect(
      insert(
        `(1, 'x', 'observation', 'topic:a', 'owner', 'x', '[]', '{}', now())`,
      ),
    ).rejects.toThrow(/assistant_notes_prediction_check/u);
    await expect(
      insert(
        `(1, 'x', 'observation', 'topic:a', 'robot', 'x', '[]', null, now())`,
      ),
    ).rejects.toThrow(/assistant_notes_author_check/u);
  });

  it("rolls 0080 back and reapplies it, and refuses while notes exist", async () => {
    await store.append(decision, AT);
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/assistant notes exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from assistant_notes`);
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.assistant_notes') as name`,
        );
        expect(absent!.name).toBeNull();
        await transaction.execute(
          sql.raw(up.replaceAll("--> statement-breakpoint", "")),
        );
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
