import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  undoDealSettings,
  undoThesis,
} from "@/modules/real-estate/application/undo-change";
import type { ChangeProvenance } from "@/modules/real-estate/domain/change-provenance";
import { NO_SETTINGS } from "@/modules/real-estate/domain/deal-settings";
import { FIRST_THESIS_PROPOSAL } from "@/modules/real-estate/domain/real-estate-thesis";
import { createPostgresDealSettingsStore } from "@/server/db/postgres-deal-settings-store";
import { createPostgresThesisStore } from "@/server/db/postgres-thesis-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const settings = createPostgresDealSettingsStore(database);
const theses = createPostgresThesisStore(database);
const AT = "2026-12-10T12:00:00.000Z";
const LATER = "2026-12-10T13:00:00.000Z";

const ASSISTANT: ChangeProvenance = {
  author: "assistant",
  reason: "El owner recibió un presupuesto de obra.",
  basis: { kind: "quote", detail: "Obras Norte, 2026-12-01: 0,25 ICC." },
  undoesRevision: null,
};

const up = readFileSync(
  "drizzle/0081_real_estate_change_provenance.sql",
  "utf8",
);
const rollbackBody = readFileSync(
  "drizzle/rollback/0081_real_estate_change_provenance.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

beforeEach(async () => {
  await database.delete(schema.reDealSettings);
  await database.delete(schema.reTheses);
});

afterAll(async () => {
  await client.end();
});

describe("PostgreSQL change provenance (F14-06, migration 0081)", () => {
  it("stores who changed the numbers and why, and the owner's undo", async () => {
    await settings.append(
      0,
      { ...NO_SETTINGS, values: { annualReturn: 0.12 } },
      AT,
    );
    expect(
      await settings.append(
        1,
        { ...NO_SETTINGS, values: { annualReturn: 0.12, worksFinishes: 0.25 } },
        LATER,
        ASSISTANT,
      ),
    ).toBe("recorded");
    const [assistant, owner] = await settings.list(2);
    expect(assistant!.provenance).toEqual(ASSISTANT);
    expect(owner!.provenance).toEqual({
      author: "owner",
      reason: null,
      basis: null,
      undoesRevision: null,
    });

    expect(await undoDealSettings(settings, 2, LATER)).toBe("recorded");
    expect(await settings.readLatest()).toMatchObject({
      revision: 3,
      settings: { values: { annualReturn: 0.12 } },
      provenance: { author: "owner", undoesRevision: 2 },
    });
  });

  it("guards a thesis revision by its base and reads any revision", async () => {
    const created = await theses.append(null, FIRST_THESIS_PROPOSAL, AT, {
      provenance: { ...ASSISTANT, basis: null },
      baseRevision: 0,
    });
    if (created.result !== "recorded") throw new Error("seed");
    const id = created.thesisId;
    expect(
      await theses.append(
        id,
        { ...FIRST_THESIS_PROPOSAL, almostWithin: 0.2 },
        LATER,
        { baseRevision: 0 },
      ),
    ).toEqual({ result: "conflict" });
    expect(
      await theses.append(
        id,
        { ...FIRST_THESIS_PROPOSAL, almostWithin: 0.2 },
        LATER,
        { baseRevision: 1 },
      ),
    ).toEqual({ result: "recorded", thesisId: id, revision: 2 });
    expect(await theses.readRevision(id, 1)).toMatchObject({
      almostWithin: 0.15,
      provenance: { author: "assistant", reason: ASSISTANT.reason },
    });
    const listed = await theses.listRevisions(5);
    expect(listed.map((row) => row.revision)).toEqual([2, 1]);

    expect(await undoThesis(theses, id, 2, LATER)).toBe("recorded");
    expect(await theses.readRevision(id, 3)).toMatchObject({
      almostWithin: 0.15,
      provenance: { author: "owner", undoesRevision: 2 },
    });
  });

  it("refuses an assistant revision without a reason or a basis", async () => {
    await expect(
      client.unsafe(
        `insert into re_deal_settings (revision, rule_version, settings, recorded_at, author, reason)
          values (1, 'deal-settings-1.0.0', '{}'::jsonb, now(), 'assistant', 'porque sí')`,
      ),
    ).rejects.toThrow(/re_deal_settings_author_check/u);
    await expect(
      client.unsafe(
        `insert into re_deal_settings (revision, rule_version, settings, recorded_at, author, reason, basis)
          values (1, 'deal-settings-1.0.0', '{}'::jsonb, now(), 'assistant', 'x', '{"detail":"y"}'::jsonb)`,
      ),
    ).rejects.toThrow(/re_deal_settings_basis_check/u);
    await expect(
      client.unsafe(
        `insert into re_deal_settings (revision, rule_version, settings, recorded_at, undoes_revision)
          values (1, 'deal-settings-1.0.0', '{}'::jsonb, now(), 1)`,
      ),
    ).rejects.toThrow(/re_deal_settings_undoes_check/u);
    await expect(
      theses.append(null, FIRST_THESIS_PROPOSAL, AT, {
        provenance: { ...ASSISTANT, reason: null },
      }),
    ).rejects.toThrow();
  });

  it("rolls 0081 back and reapplies it, and refuses while provenance exists", async () => {
    await settings.append(
      0,
      { ...NO_SETTINGS, values: { annualReturn: 0.12 } },
      AT,
      ASSISTANT,
    );
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/change provenance exists/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_deal_settings`);
        await transaction.execute(sql.raw(rollbackBody));
        const [columns] = await transaction.execute(
          sql`select count(*) as n from information_schema.columns
            where table_name in ('re_deal_settings', 're_theses')
              and column_name in ('author', 'reason', 'basis', 'undoes_revision')`,
        );
        expect(Number(columns!.n)).toBe(0);
        for (const statement of up.split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
