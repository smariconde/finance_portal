import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { AlertDelivery } from "@/modules/real-estate/application/real-estate-alert-delivery";
import {
  REAL_ESTATE_ALERTS_VERSION,
  type AlertSnapshot,
} from "@/modules/real-estate/domain/real-estate-alerts";
import { createPostgresAlertDeliveryStore } from "@/server/db/postgres-alert-delivery-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 2,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const store = createPostgresAlertDeliveryStore(database);

const SNAPSHOT: AlertSnapshot = {
  version: REAL_ESTATE_ALERTS_VERSION,
  units: {},
  theses: {},
};
const HASH = "a".repeat(64);

function delivery(overrides: Partial<AlertDelivery>): AlertDelivery {
  return {
    runId: "00000000-0000-4000-8000-000000000001",
    ruleVersion: REAL_ESTATE_ALERTS_VERSION,
    evaluatedAt: "2026-12-17T13:00:00.000Z",
    status: "baseline",
    baselineRunId: null,
    lineCount: 0,
    snapshot: SNAPSHOT,
    messageSha256: HASH,
    failure: null,
    recordedAt: "2026-12-17T13:00:01.000Z",
    ...overrides,
  };
}

afterAll(async () => {
  await client.end();
});

beforeEach(async () => {
  await database.delete(schema.reAlertDeliveries);
});

describe("re_alert_deliveries (F15-04)", () => {
  it("una fila por corrida, la base es la última que no falló y sólo ella guarda su estado", async () => {
    expect(await store.readBaseline()).toBeNull();
    const first = delivery({});
    expect(await store.record(first)).toBe(true);
    expect(await store.record(first)).toBe(false);
    expect(await store.hasDelivery(first.runId)).toBe(true);

    await store.record(
      delivery({
        runId: "00000000-0000-4000-8000-000000000002",
        status: "failed",
        baselineRunId: first.runId,
        lineCount: 3,
        snapshot: null,
        messageSha256: null,
        failure: "source_disabled",
        recordedAt: "2026-12-17T14:00:00.000Z",
      }),
    );
    expect((await store.readBaseline())?.runId).toBe(first.runId);

    await store.record(
      delivery({
        runId: "00000000-0000-4000-8000-000000000003",
        status: "empty",
        baselineRunId: first.runId,
        messageSha256: null,
        recordedAt: "2026-12-17T15:00:00.000Z",
      }),
    );
    expect((await store.readBaseline())?.runId).toBe(
      "00000000-0000-4000-8000-000000000003",
    );
    const kept = await database.execute(
      sql`select count(*)::int as n from re_alert_deliveries where snapshot is not null`,
    );
    expect(kept).toEqual([{ n: 1 }]);
  });

  it("los checks reflejan el esquema: una falla sin código o con estado no entra", async () => {
    await expect(
      store.record(
        delivery({ status: "failed", failure: null, snapshot: null }),
      ),
    ).rejects.toThrow();
    await expect(
      store.record(
        delivery({
          status: "failed",
          failure: "http_401",
          messageSha256: null,
        }),
      ),
    ).rejects.toThrow();
    await expect(
      store.record(delivery({ status: "sent", messageSha256: null })),
    ).rejects.toThrow();
  });

  it("rolls 0087 back and reapplies it", async () => {
    const strip = (text: string) => text.replace(/^(BEGIN|COMMIT);$/gm, "");
    const table = sql`select count(*)::int as n from information_schema.tables
      where table_name = 're_alert_deliveries'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            strip(
              readFileSync(
                "drizzle/rollback/0087_real_estate_alert_deliveries.down.sql",
                "utf8",
              ),
            ),
          ),
        );
        expect(await transaction.execute(table)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0087_real_estate_alert_deliveries.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(table)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
