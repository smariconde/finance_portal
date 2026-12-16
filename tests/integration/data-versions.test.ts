import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { DATA_VERSIONED_TABLES } from "@/server/db/data-versioned-tables";
import { readDataVersions } from "@/server/db/postgres-data-versions";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  prepare: false,
});
const database = drizzle(client, { schema });

afterAll(async () => {
  await client.end();
});

const versionOf = async (table: (typeof DATA_VERSIONED_TABLES)[number]) =>
  (await readDataVersions(database, [table])).get(table) ?? null;

/** Una escritura que no deja filas: la sentencia igual corre el trigger. */
const emptyWrite = (table: string) =>
  sql.raw(`delete from "${table}" where false`);

describe("data_versions (F10-10)", () => {
  it("has exactly one statement trigger per declared table", async () => {
    const rows = await database.execute<{ table_name: string }>(sql`
      select c.relname as table_name
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      where not t.tgisinternal and t.tgname = c.relname || '_data_version'
    `);
    expect(rows.map((row) => row.table_name).sort()).toEqual(
      [...DATA_VERSIONED_TABLES].sort(),
    );
  });

  it("moves on every kind of write and never repeats a value", async () => {
    const seen = new Set<number | null>([await versionOf("re_theses")]);
    for (const statement of [
      "delete from re_theses where false",
      "update re_theses set revision = revision where false",
    ]) {
      await database.execute(sql.raw(statement));
      const version = await versionOf("re_theses");
      expect(version).not.toBeNull();
      expect(seen.has(version)).toBe(false);
      seen.add(version);
    }
  });

  it("moves only the table written", async () => {
    const before = await readDataVersions(database, [
      "security_prices",
      "re_listings",
    ]);
    await database.execute(emptyWrite("security_prices"));
    const after = await readDataVersions(database, [
      "security_prices",
      "re_listings",
    ]);
    expect(after.get("security_prices")).not.toBe(
      before.get("security_prices"),
    );
    expect(after.get("re_listings")).toBe(before.get("re_listings"));
  });

  it("does not move when the writing transaction rolls back", async () => {
    const before = await versionOf("valuation_runs");
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(emptyWrite("valuation_runs"));
        throw new Error("rolled-back");
      }),
    ).rejects.toThrow("rolled-back");
    expect(await versionOf("valuation_runs")).toBe(before);
  });

  it("reads a never-written table as null", async () => {
    await database
      .transaction(async (transaction) => {
        await transaction.execute(
          sql`delete from data_versions where table_name = 'price_events'`,
        );
        const versions = await readDataVersions(transaction as never, [
          "price_events",
        ]);
        expect(versions.get("price_events")).toBeNull();
        transaction.rollback();
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error) || !/rollback/i.test(error.message))
          throw error;
      });
  });

  it("supports the paired rollbacks of 0083, 0073, 0072 and 0071 and a clean reapply", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const read = (path: string) => readFileSync(path, "utf8");
    const triggers = sql`select count(*)::int as triggers from pg_trigger where tgname like '%\_data_version'`;
    await expect(
      database.transaction(async (transaction) => {
        // 0083's, 0073's and 0072's triggers use 0071's function: undo them first.
        await transaction.execute(
          sql.raw(
            strip(
              read("drizzle/rollback/0083_real_estate_evaluation.down.sql"),
            ),
          ),
        );
        await transaction.execute(
          sql.raw(
            strip(
              read("drizzle/rollback/0073_calendar_data_versions.down.sql"),
            ),
          ),
        );
        await transaction.execute(
          sql.raw(
            strip(read("drizzle/rollback/0072_graph_data_versions.down.sql")),
          ),
        );
        await transaction.execute(
          sql.raw(strip(read("drizzle/rollback/0071_data_versions.down.sql"))),
        );
        const [gone] = await transaction.execute(
          sql`select to_regclass('public.data_versions') as name,
                     (select count(*) from pg_trigger where tgname like '%\_data_version')::int as triggers`,
        );
        expect(gone).toEqual({ name: null, triggers: 0 });
        // A write with the triggers gone still works.
        await transaction.execute(emptyWrite("re_listings"));
        for (const file of [
          "drizzle/0071_data_versions.sql",
          "drizzle/0072_graph_data_versions.sql",
          "drizzle/0073_calendar_data_versions.sql",
          "drizzle/0083_real_estate_evaluation.sql",
        ])
          for (const statement of read(file).split("--> statement-breakpoint"))
            await transaction.execute(sql.raw(statement));
        const [back] = await transaction.execute(triggers);
        expect(back).toEqual({ triggers: DATA_VERSIONED_TABLES.length });
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
