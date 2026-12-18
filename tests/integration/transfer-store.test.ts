import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createPostgresTransferStore } from "@/server/db/postgres-transfer-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const store = createPostgresTransferStore(database);

afterAll(async () => {
  await client.end();
});

beforeEach(async () => {
  await database.delete(schema.databaseTransferDays);
  await database.delete(schema.databaseTransferAlerts);
});

const AT = "2026-12-20T12:00:00.000Z";

describe("database_transfer_days (F15-05)", () => {
  it("has no first day before counting", async () => {
    expect(await store.firstDay("runtime")).toBeNull();
  });

  it("adds by day and scope and answers the month without other months", async () => {
    await store.add({
      day: "2026-11-30",
      scope: "runtime",
      bytes: 999,
      at: AT,
    });
    await store.add({
      day: "2026-12-01",
      scope: "runtime",
      bytes: 100,
      at: AT,
    });
    await store.add({ day: "2026-12-01", scope: "mcp", bytes: 7, at: AT });
    expect(
      await store.add({
        day: "2026-12-20",
        scope: "runtime",
        bytes: 40,
        at: AT,
      }),
    ).toBe(140);
    expect(
      await store.add({
        day: "2026-12-20",
        scope: "runtime",
        bytes: 2,
        at: AT,
      }),
    ).toBe(142);
    expect(await store.readDays("2026-12", "runtime")).toEqual([
      { day: "2026-12-01", bytes: 100, requests: 1 },
      { day: "2026-12-20", bytes: 42, requests: 2 },
    ]);
    expect(await store.dayBytes("2026-12-01", "mcp")).toBe(7);
    expect(await store.dayBytes("2026-12-02", "mcp")).toBe(0);
    expect(await store.firstDay("runtime")).toBe("2026-11-30");
    expect(await store.firstDay("mcp")).toBe("2026-12-01");
  });

  it("concurrent adds lose nothing", async () => {
    await Promise.all(
      Array.from({ length: 20 }, () =>
        store.add({ day: "2026-12-20", scope: "runtime", bytes: 5, at: AT }),
      ),
    );
    expect(await store.dayBytes("2026-12-20", "runtime")).toBe(100);
  });

  it("holds bytes beyond 32 bits", async () => {
    expect(
      await store.add({
        day: "2026-12-20",
        scope: "runtime",
        bytes: 4_900_000_000,
        at: AT,
      }),
    ).toBe(4_900_000_000);
  });

  it("refuses an unknown scope or negative bytes", async () => {
    await expect(
      store.add({
        day: "2026-12-20",
        scope: "other" as "mcp",
        bytes: 1,
        at: AT,
      }),
    ).rejects.toThrow();
    await expect(
      store.add({ day: "2026-12-20", scope: "mcp", bytes: -1, at: AT }),
    ).rejects.toThrow();
  });
});

describe("database_transfer_alerts (F15-05)", () => {
  const claim = (at: string) =>
    store.claimAlert({
      month: "2026-12",
      thresholdPct: 70,
      monthBytes: 3_600_000_000,
      at,
      retryAfterMs: 3_600_000,
    });

  it("one claim wins among concurrent ones and a sent alert is never claimed again", async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () => claim(AT)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    await store.settleAlert({
      month: "2026-12",
      thresholdPct: 70,
      status: "sent",
      failure: null,
      at: AT,
    });
    expect(await claim("2026-12-28T00:00:00.000Z")).toBe(false);
    expect(await store.readAlerts("2026-12")).toEqual([
      expect.objectContaining({
        thresholdPct: 70,
        status: "sent",
        failure: null,
      }),
    ]);
  });

  it("a failed alert is claimed again only after the retry interval", async () => {
    expect(await claim(AT)).toBe(true);
    await store.settleAlert({
      month: "2026-12",
      thresholdPct: 70,
      status: "failed",
      failure: "http_502",
      at: AT,
    });
    expect(await claim("2026-12-20T12:30:00.000Z")).toBe(false);
    expect(await claim("2026-12-20T13:00:00.000Z")).toBe(true);
  });

  it("refuses a failure without a code and a threshold outside 70 and 90", async () => {
    await expect(
      database.insert(schema.databaseTransferAlerts).values({
        month: "2026-12",
        thresholdPct: 70,
        monthBytes: 1,
        status: "failed",
        failure: null,
        recordedAt: new Date(AT),
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.databaseTransferAlerts).values({
        month: "2026-12",
        thresholdPct: 80,
        monthBytes: 1,
        status: "sent",
        failure: null,
        recordedAt: new Date(AT),
      }),
    ).rejects.toThrow();
  });

  it("rolls 0088 back and reapplies it", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const tables = sql`select count(*)::int as n from information_schema.tables
      where table_name in ('database_transfer_days', 'database_transfer_alerts')`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            strip(
              readFileSync(
                "drizzle/rollback/0088_database_transfer_days.down.sql",
                "utf8",
              ),
            ),
          ),
        );
        expect(await transaction.execute(tables)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0088_database_transfer_days.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(tables)).toEqual([{ n: 2 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
