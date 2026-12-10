import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { OWNER_EDIT } from "@/modules/real-estate/domain/change-provenance";
import {
  NO_SETTINGS,
  type DealSettings,
} from "@/modules/real-estate/domain/deal-settings";
import { createPostgresDealSettingsStore } from "@/server/db/postgres-deal-settings-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const store = createPostgresDealSettingsStore(database);
const AT = "2026-12-08T12:00:00.000Z";

const own: DealSettings = {
  values: { rentYield: 0.06, annualReturn: 0.12 },
  iccMonth: null,
  parkingRentOn: null,
  off: ["parking"],
};

const up = readFileSync("drizzle/0078_real_estate_deal_settings.sql", "utf8");
const rollbackBody = readFileSync(
  "drizzle/rollback/0078_real_estate_deal_settings.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

beforeEach(async () => {
  await database.delete(schema.reDealSettings);
});
afterAll(async () => {
  await database.delete(schema.reDealSettings);
  await client.end();
});

describe("PostgreSQL owner deal settings (F13-32, migration 0078)", () => {
  it("starts empty, revises only on change and keeps every revision", async () => {
    expect(await store.readLatest()).toBeNull();
    expect(await store.append(0, NO_SETTINGS, AT)).toBe("unchanged");
    expect(await store.append(0, own, AT)).toBe("recorded");
    expect(await store.append(1, { ...own }, AT)).toBe("unchanged");
    // Volver a los del portal es otra revisión, no un borrado.
    expect(await store.append(1, NO_SETTINGS, AT)).toBe("recorded");
    expect(await store.list(5)).toEqual([
      {
        revision: 2,
        settings: NO_SETTINGS,
        recordedAt: AT,
        provenance: OWNER_EDIT,
      },
      { revision: 1, settings: own, recordedAt: AT, provenance: OWNER_EDIT },
    ]);
    expect(await store.list(1)).toHaveLength(1);
    expect(await store.readLatest()).toMatchObject({ revision: 2 });
  });

  it("refuses to write over a revision the owner did not see", async () => {
    await store.append(0, own, AT);
    expect(await store.append(0, NO_SETTINGS, AT)).toBe("conflict");
    expect(await store.append(7, NO_SETTINGS, AT)).toBe("conflict");
    expect((await store.readLatest())?.settings).toEqual(own);
  });

  it("lets only one of two concurrent saves win", async () => {
    const results = await Promise.all(
      [0.06, 0.07, 0.08].map((rentYield) =>
        store.append(0, { ...NO_SETTINGS, values: { rentYield } }, AT),
      ),
    );
    expect(results.toSorted()).toEqual(["conflict", "conflict", "recorded"]);
  });

  it("refuses rows the schema would refuse and reads an old one with today's rules", async () => {
    const insert = (revision: number, settings: string) =>
      client.unsafe(
        `insert into re_deal_settings (revision, rule_version, settings, recorded_at)
          values (${revision}, 'deal-settings-0.0.0', ${settings}, now())`,
      );
    await expect(insert(0, `'{}'`)).rejects.toThrow(
      /re_deal_settings_revision_check/u,
    );
    await expect(insert(1, `'[]'`)).rejects.toThrow(
      /re_deal_settings_settings_check/u,
    );
    await insert(1, `'{"values":{"rentYield":9,"retirado":1,"buyCost":0.04}}'`);
    expect((await store.readLatest())?.settings).toMatchObject({
      values: { buyCost: 0.04 },
    });
  });

  it("rolls 0078 back and reapplies it, and refuses while settings exist", async () => {
    await store.append(0, own, AT);
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/owner deal settings exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_deal_settings`);
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_deal_settings') as name`,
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
