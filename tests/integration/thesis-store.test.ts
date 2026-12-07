import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FIRST_THESIS_PROPOSAL } from "@/modules/real-estate/domain/real-estate-thesis";
import { createPostgresThesisStore } from "@/server/db/postgres-thesis-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const AT = "2026-12-02T12:00:00.000Z";

const up = readFileSync("drizzle/0068_real_estate_theses.sql", "utf8");
const rollbackBody = readFileSync(
  "drizzle/rollback/0068_real_estate_theses.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

const upBestUse = readFileSync(
  "drizzle/0069_real_estate_best_use_thesis.sql",
  "utf8",
);
const rollbackBestUse = readFileSync(
  "drizzle/rollback/0069_real_estate_best_use_thesis.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

beforeAll(async () => {
  await database.delete(schema.reTheses);
});
afterAll(async () => {
  await database.delete(schema.reTheses);
  await client.end();
});

describe("PostgreSQL owner theses (F13-17, migration 0068)", () => {
  it("creates, revises only on change, archives and lists the latest revision", async () => {
    const store = createPostgresThesisStore(database);
    const created = await store.append(null, FIRST_THESIS_PROPOSAL, AT);
    if (created.result !== "recorded") throw new Error(created.result);
    const id = created.thesisId;
    expect(await store.append(id, { ...FIRST_THESIS_PROPOSAL }, AT)).toEqual({
      result: "unchanged",
      thesisId: id,
    });
    expect(
      await store.append(
        id,
        { ...FIRST_THESIS_PROPOSAL, priceMaxUsd: 180_000, almostWithin: 0.2 },
        AT,
      ),
    ).toEqual({ result: "recorded", thesisId: id });
    expect(
      await store.append(
        "00000000-0000-4000-8000-000000000099",
        FIRST_THESIS_PROPOSAL,
        AT,
      ),
    ).toEqual({ result: "unknown_thesis" });

    const [latest] = await store.listLatest();
    expect(latest).toEqual({
      ...FIRST_THESIS_PROPOSAL,
      thesisId: id,
      revision: 2,
      recordedAt: AT,
      priceMaxUsd: 180_000,
      almostWithin: 0.2,
    });
    await store.append(id, { ...latest, archived: true }, AT);
    expect((await store.listLatest())[0]).toMatchObject({
      revision: 3,
      archived: true,
    });
  });

  it("numbers concurrent revisions without gaps", async () => {
    const store = createPostgresThesisStore(database);
    const created = await store.append(null, FIRST_THESIS_PROPOSAL, AT);
    if (created.result !== "recorded") throw new Error(created.result);
    await Promise.all(
      [1, 2, 3, 4].map((step) =>
        store.append(
          created.thesisId,
          { ...FIRST_THESIS_PROPOSAL, priceMaxUsd: 100_000 + step },
          AT,
        ),
      ),
    );
    const revisions = await client`select revision from re_theses
      where thesis_id = ${created.thesisId} order by revision`;
    expect(revisions.map((row) => row.revision)).toEqual([1, 2, 3, 4, 5]);
  });

  it("refuses rows the schema would refuse", async () => {
    const insert = (columns: string) =>
      client.unsafe(`insert into re_theses (thesis_id, revision, name, deal_kind, barrios,
        include_neighbors, property_types, price_min_usd, price_max_usd, almost_within,
        archived, recorded_at) values ${columns}`);
    await expect(
      insert(
        `(gen_random_uuid(), 1, ' ', 'livein', '["juniors"]', false, '["house"]', null, null, 0.15, false, now())`,
      ),
    ).rejects.toThrow(/re_theses_name_check/u);
    await expect(
      insert(
        `(gen_random_uuid(), 1, 'x', 'rent', '["juniors"]', false, '["house"]', null, null, 0.15, false, now())`,
      ),
    ).rejects.toThrow(/re_theses_deal_kind_check/u);
    await expect(
      insert(
        `(gen_random_uuid(), 1, 'x', 'livein', '[]', false, '["house"]', null, null, 0.15, false, now())`,
      ),
    ).rejects.toThrow(/re_theses_barrios_check/u);
    await expect(
      insert(
        `(gen_random_uuid(), 1, 'x', 'livein', '["juniors"]', false, '["house"]', 200, 100, 0.15, false, now())`,
      ),
    ).rejects.toThrow(/re_theses_price_check/u);
    await expect(
      insert(
        `(gen_random_uuid(), 1, 'x', 'livein', '["juniors"]', false, '["house"]', null, null, 0.9, false, now())`,
      ),
    ).rejects.toThrow(/re_theses_almost_within_check/u);
  });

  it("rolls 0068 back and reapplies it, and refuses while a thesis exists", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/owner theses exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_theses`);
        await transaction.execute(
          sql`update re_portfolio set discard_reason = null`,
        );
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_theses') as name,
            (select count(*) from information_schema.columns
              where table_name = 're_portfolio' and column_name = 'discard_reason') as columns`,
        );
        expect(absent!.name).toBeNull();
        expect(Number(absent!.columns)).toBe(0);
        for (const statement of up.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});

describe("PostgreSQL best-use theses (F13-20, migration 0069)", () => {
  it("stores a best-use thesis, refuses the rollback while one exists, and reapplies", async () => {
    const store = createPostgresThesisStore(database);
    const created = await store.append(
      null,
      { ...FIRST_THESIS_PROPOSAL, name: "Mejor uso", dealKind: "best_use" },
      AT,
    );
    if (created.result !== "recorded") throw new Error(created.result);
    const latest = await store.listLatest();
    expect(
      latest.find((thesis) => thesis.thesisId === created.thesisId)?.dealKind,
    ).toBe("best_use");

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBestUse));
      }),
    ).rejects.toThrow(/best-use theses exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql`delete from re_theses where deal_kind = 'best_use'`,
        );
        await transaction.execute(sql.raw(rollbackBestUse));
        const checkDefinition = async () => {
          const [row] = await transaction.execute(
            sql`select pg_get_constraintdef(oid) as definition from pg_constraint
              where conname = 're_theses_deal_kind_check'`,
          );
          return String(row!.definition);
        };
        expect(await checkDefinition()).not.toContain("best_use");
        for (const statement of upBestUse.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        expect(await checkDefinition()).toContain("best_use");
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});

describe("PostgreSQL expand theses and negotiations (F13-22, migration 0074)", () => {
  it("stores an expand thesis, refuses the rollback while one exists, and reapplies", async () => {
    const up = readFileSync("drizzle/0074_real_estate_expand_case.sql", "utf8");
    const rollback = readFileSync(
      "drizzle/rollback/0074_real_estate_expand_case.down.sql",
      "utf8",
    )
      .replace(/^BEGIN;$/mu, "")
      .replace(/^COMMIT;$/mu, "");
    const store = createPostgresThesisStore(database);
    const created = await store.append(
      null,
      { ...FIRST_THESIS_PROPOSAL, name: "Ampliar", dealKind: "expand" },
      AT,
    );
    expect(created.result).toBe("recorded");

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollback));
      }),
    ).rejects.toThrow(/expand cases exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql`delete from re_theses where deal_kind = 'expand'`,
        );
        const definitions = async () =>
          (
            await transaction.execute(
              sql`select pg_get_constraintdef(oid) as definition from pg_constraint
                where conname in ('re_theses_deal_kind_check', 're_negotiation_kind_check')`,
            )
          ).map((row) => String(row.definition).includes("expand"));
        expect(await definitions()).toEqual([true, true]);
        await transaction.execute(sql.raw(rollback));
        expect(await definitions()).toEqual([false, false]);
        await transaction.execute(
          sql.raw(up.replaceAll("--> statement-breakpoint", "")),
        );
        expect(await definitions()).toEqual([true, true]);
        throw new Error("undo");
      }),
    ).rejects.toThrow("undo");
  });
});

describe("PostgreSQL parking theses and negotiations (F13-24, migration 0075)", () => {
  it("stores a parking thesis, refuses the rollback while one exists, and reapplies", async () => {
    const up = readFileSync(
      "drizzle/0075_real_estate_parking_case.sql",
      "utf8",
    );
    const rollback = readFileSync(
      "drizzle/rollback/0075_real_estate_parking_case.down.sql",
      "utf8",
    )
      .replace(/^BEGIN;$/mu, "")
      .replace(/^COMMIT;$/mu, "");
    const store = createPostgresThesisStore(database);
    const created = await store.append(
      null,
      { ...FIRST_THESIS_PROPOSAL, name: "Cochera", dealKind: "parking" },
      AT,
    );
    expect(created.result).toBe("recorded");

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollback));
      }),
    ).rejects.toThrow(/parking cases exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql`delete from re_theses where deal_kind = 'parking'`,
        );
        const definitions = async () =>
          (
            await transaction.execute(
              sql`select pg_get_constraintdef(oid) as definition from pg_constraint
                where conname in ('re_theses_deal_kind_check', 're_negotiation_kind_check')`,
            )
          ).map((row) => String(row.definition).includes("parking"));
        expect(await definitions()).toEqual([true, true]);
        await transaction.execute(sql.raw(rollback));
        expect(await definitions()).toEqual([false, false]);
        await transaction.execute(
          sql.raw(up.replaceAll("--> statement-breakpoint", "")),
        );
        expect(await definitions()).toEqual([true, true]);
        throw new Error("undo");
      }),
    ).rejects.toThrow("undo");
  });
});
