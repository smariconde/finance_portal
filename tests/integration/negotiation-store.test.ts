import { readFileSync } from "node:fs";

import { inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import { PRICE_CUTS_TWICE } from "@/modules/real-estate/infrastructure/synthetic-listings";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import { createPostgresNegotiationStore } from "@/server/db/postgres-negotiation-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });

const parsed = parseListingCapture({
  ...PRICE_CUTS_TWICE.captures[0],
  externalId: "SYN-NEGOTIATION-1",
});
if (!parsed.ok) throw new Error("fixture capture must parse");
const capture = parsed.capture;
const ref = { source: capture.source, externalId: capture.externalId };
const AT = "2026-12-01T12:00:00.000Z";

const FROZEN = {
  dealCase: "flip" as const,
  version: "deal-flip-1.0.0",
  inputHash: "e".repeat(64),
  maxPurchaseUsd: 88_000,
  askingUsd: 120_000,
};

const up = readFileSync("drizzle/0064_real_estate_negotiation.sql", "utf8");
const rollbackBody = readFileSync(
  "drizzle/rollback/0064_real_estate_negotiation.down.sql",
  "utf8",
)
  .replace(/^BEGIN;$/mu, "")
  .replace(/^COMMIT;$/mu, "");

async function cleanup() {
  const rows = await database
    .select({ listingId: schema.reListings.listingId })
    .from(schema.reListings)
    .where(inArray(schema.reListings.externalId, [capture.externalId]));
  const ids = rows.map((row) => row.listingId);
  if (ids.length === 0) return;
  await database
    .delete(schema.reNegotiation)
    .where(inArray(schema.reNegotiation.listingId, ids));
  await database
    .delete(schema.reListingPhotoFingerprints)
    .where(inArray(schema.reListingPhotoFingerprints.listingId, ids));
  await database
    .delete(schema.reListingRevisions)
    .where(inArray(schema.reListingRevisions.listingId, ids));
  await database
    .delete(schema.reListings)
    .where(inArray(schema.reListings.listingId, ids));
}

beforeAll(async () => {
  await cleanup();
  await createPostgresListingStore(database).applyCapture(capture, AT);
});
afterAll(async () => {
  await cleanup();
  await client.end();
});

describe("PostgreSQL negotiation log (F13-09, migration 0064)", () => {
  it("appends entries in order and reads them back exactly", async () => {
    const store = createPostgresNegotiationStore(database);
    expect(await store.readEntries(ref)).toEqual([]);
    expect(
      await store.readEntries({ source: ref.source, externalId: "NOPE" }),
    ).toBeNull();

    expect(await store.append(ref, { kind: "case", frozen: FROZEN }, AT)).toBe(
      "recorded",
    );
    expect(await store.append(ref, { kind: "case", frozen: FROZEN }, AT)).toBe(
      "unchanged",
    );
    expect(
      await store.append(
        ref,
        {
          kind: "offer",
          party: "owner",
          amount: "95000.5",
          currency: "USD",
          occurredOn: "2026-11-30",
          conditions: "contado",
        },
        AT,
      ),
    ).toBe("recorded");
    expect(
      await store.append(
        ref,
        { kind: "outcome", outcome: "open", occurredOn: "2026-11-30" },
        AT,
      ),
    ).toBe("unchanged");
    expect(
      await store.append(
        ref,
        { kind: "outcome", outcome: "withdrawn", occurredOn: "2026-12-01" },
        AT,
      ),
    ).toBe("recorded");

    expect(await store.readEntries(ref)).toEqual([
      { sequence: 1, recordedAt: AT, kind: "case", frozen: FROZEN },
      {
        sequence: 2,
        recordedAt: AT,
        kind: "offer",
        party: "owner",
        amount: "95000.5",
        currency: "USD",
        occurredOn: "2026-11-30",
        conditions: "contado",
      },
      {
        sequence: 3,
        recordedAt: AT,
        kind: "outcome",
        outcome: "withdrawn",
        occurredOn: "2026-12-01",
      },
    ]);
    expect(
      await store.append(
        { source: ref.source, externalId: "NOPE" },
        { kind: "outcome", outcome: "accepted", occurredOn: "2026-12-01" },
        AT,
      ),
    ).toBe("unknown_listing");
  });

  it("numbers concurrent offers without gaps or collisions", async () => {
    const store = createPostgresNegotiationStore(database);
    const before = (await store.readEntries(ref))!.length;
    await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        store.append(
          ref,
          {
            kind: "offer",
            party: "seller",
            amount: String(110_000 - index * 1_000),
            currency: "ARS",
            occurredOn: "2026-12-01",
            conditions: null,
          },
          AT,
        ),
      ),
    );
    const entries = (await store.readEntries(ref))!;
    expect(entries.map((entry) => entry.sequence)).toEqual(
      Array.from({ length: before + 5 }, (_, index) => index + 1),
    );
  });

  it("refuses rows that mix the columns of another kind", async () => {
    const [row] = await database
      .select({ listingId: schema.reListings.listingId })
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [capture.externalId]));
    const id = row!.listingId;
    await expect(
      client`insert into re_negotiation (listing_id, sequence, kind, occurred_on, party, amount, currency, recorded_at)
             values (${id}, 900, 'offer', '2026-12-01', 'owner', 0, 'USD', now())`,
    ).rejects.toThrow(/re_negotiation_kind_check/u);
    await expect(
      client`insert into re_negotiation (listing_id, sequence, kind, occurred_on, party, amount, currency, outcome, recorded_at)
             values (${id}, 901, 'offer', '2026-12-01', 'owner', 10, 'USD', 'open', now())`,
    ).rejects.toThrow(/re_negotiation_kind_check/u);
    await expect(
      client`insert into re_negotiation (listing_id, sequence, kind, recorded_at)
             values (${id}, 902, 'outcome', now())`,
    ).rejects.toThrow(/re_negotiation_kind_check/u);
    await expect(
      client`insert into re_negotiation (listing_id, sequence, kind, deal_case, case_version, case_input_hash, case_max_purchase_usd, case_asking_usd, recorded_at)
             values (${id}, 903, 'case', 'parking', 'x', ${"f".repeat(64)}, 1, 1, now())`,
    ).rejects.toThrow(/re_negotiation_kind_check/u);
  });

  it("rolls 0064 back and reapplies it, and refuses while an entry exists", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/owner negotiation entries exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_negotiation`);
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_negotiation') as name`,
        );
        expect(absent!.name).toBeNull();
        for (const statement of up.split("--> statement-breakpoint")) {
          await transaction.execute(sql.raw(statement));
        }
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });
});
