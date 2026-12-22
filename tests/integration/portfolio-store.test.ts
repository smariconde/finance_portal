import { readFileSync } from "node:fs";

import { inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import type { VisitNote } from "@/modules/real-estate/domain/listing-portfolio";
import { PRICE_CUTS_TWICE } from "@/modules/real-estate/infrastructure/synthetic-listings";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import { createPostgresPortfolioStore } from "@/server/db/postgres-portfolio-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });

const parsed = parseListingCapture({
  ...PRICE_CUTS_TWICE.captures[0],
  externalId: "SYN-PORTFOLIO-1",
});
if (!parsed.ok) throw new Error("fixture capture must parse");
const capture = parsed.capture;
const ref = { source: capture.source, externalId: capture.externalId };
const AT = "2026-12-01T12:00:00.000Z";

const VISIT: VisitNote = {
  visitedOn: "2026-11-30",
  humidity: "minor",
  structure: "sound",
  installations: null,
  orientation: "NE",
  noise: "low",
  chosenScope: null,
  notes: "Mancha en el techo del baño\nterraza amplia",
};

const up = readFileSync("drizzle/0065_real_estate_portfolio.sql", "utf8");
const rollbackBody = readFileSync(
  "drizzle/rollback/0065_real_estate_portfolio.down.sql",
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
    .delete(schema.rePortfolio)
    .where(inArray(schema.rePortfolio.listingId, ids));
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

describe("PostgreSQL owner portfolio (F13-10, migration 0065)", () => {
  it("appends stages and visits and reads them back exactly", async () => {
    const store = createPostgresPortfolioStore(database);
    expect(await store.readEntries(ref)).toEqual([]);
    expect(
      await store.readEntries({ source: ref.source, externalId: "NOPE" }),
    ).toBeNull();

    expect(
      await store.append(ref, { kind: "stage", stage: "following" }, AT),
    ).toBe("recorded");
    expect(
      await store.append(ref, { kind: "stage", stage: "following" }, AT),
    ).toBe("unchanged");
    expect(await store.append(ref, { kind: "visit", ...VISIT }, AT)).toBe(
      "recorded",
    );
    expect(
      await store.append(ref, { kind: "stage", stage: "negotiating" }, AT),
    ).toBe("recorded");

    const expected = [
      {
        sequence: 1,
        recordedAt: AT,
        kind: "stage",
        stage: "following",
        discardReason: null,
      },
      { sequence: 2, recordedAt: AT, kind: "visit", ...VISIT },
      {
        sequence: 3,
        recordedAt: AT,
        kind: "stage",
        stage: "negotiating",
        discardReason: null,
      },
    ];
    expect(await store.readEntries(ref)).toEqual(expected);
    const all = await store.listAll();
    expect(all.get(`${ref.source}.${ref.externalId}`)).toEqual(expected);
    expect(
      await store.append(
        { source: ref.source, externalId: "NOPE" },
        { kind: "stage", stage: "following" },
        AT,
      ),
    ).toBe("unknown_listing");
  });

  it("keeps the discard reason and treats a new reason as a change (F13-17, 0068)", async () => {
    const store = createPostgresPortfolioStore(database);
    expect(
      await store.append(
        ref,
        { kind: "stage", stage: "discarded", discardReason: "location" },
        AT,
      ),
    ).toBe("recorded");
    expect(
      await store.append(
        ref,
        { kind: "stage", stage: "discarded", discardReason: "location" },
        AT,
      ),
    ).toBe("unchanged");
    expect(
      await store.append(
        ref,
        { kind: "stage", stage: "discarded", discardReason: "price" },
        AT,
      ),
    ).toBe("recorded");
    const entries = (await store.readEntries(ref))!;
    expect(entries.at(-1)).toMatchObject({
      kind: "stage",
      stage: "discarded",
      discardReason: "price",
    });
    expect(
      await store.append(ref, { kind: "stage", stage: "negotiating" }, AT),
    ).toBe("recorded");
  });

  it("numbers concurrent visits without gaps or collisions", async () => {
    const store = createPostgresPortfolioStore(database);
    const before = (await store.readEntries(ref))!.length;
    await Promise.all(
      Array.from({ length: 5 }, () =>
        store.append(ref, { kind: "visit", ...VISIT, notes: null }, AT),
      ),
    );
    const entries = (await store.readEntries(ref))!;
    expect(entries.map((entry) => entry.sequence)).toEqual(
      Array.from({ length: before + 5 }, (_, index) => index + 1),
    );
  });

  it("refuses rows that mix the columns of another kind or leave a set", async () => {
    const [row] = await database
      .select({ listingId: schema.reListings.listingId })
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [capture.externalId]));
    const id = row!.listingId;
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, stage, visited_on, recorded_at)
             values (${id}, 900, 'stage', 'following', '2026-12-01', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, stage, recorded_at)
             values (${id}, 901, 'stage', 'sold', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, recorded_at)
             values (${id}, 902, 'visit', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, visited_on, humidity, recorded_at)
             values (${id}, 903, 'visit', '2026-12-01', 'wet', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, visited_on, stage, recorded_at)
             values (${id}, 904, 'visit', '2026-12-01', 'following', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, stage, discard_reason, recorded_at)
             values (${id}, 905, 'stage', 'following', 'price', now())`,
    ).rejects.toThrow(/re_portfolio_discard_reason_check/u);
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, stage, discard_reason, recorded_at)
             values (${id}, 906, 'stage', 'discarded', 'boring', now())`,
    ).rejects.toThrow(/re_portfolio_discard_reason_check/u);
  });

  it("keeps the scope chosen without a visit, and 0093 refuses to roll back over it (F15-19)", async () => {
    const store = createPostgresPortfolioStore(database);
    for (const chosenScope of ["full", "full", null] as const)
      expect(await store.append(ref, { kind: "scope", chosenScope }, AT)).toBe(
        "recorded",
      );
    const entries = (await store.readEntries(ref))!;
    expect(entries.slice(-3)).toEqual(
      (["full", "full", null] as const).map((chosenScope, index) => ({
        sequence: entries.length - 2 + index,
        recordedAt: AT,
        kind: "scope",
        chosenScope,
      })),
    );
    const [row] = await database
      .select({ listingId: schema.reListings.listingId })
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [capture.externalId]));
    await expect(
      client`insert into re_portfolio (listing_id, sequence, kind, chosen_scope, notes, recorded_at)
             values (${row!.listingId}, 907, 'scope', 'full', 'x', now())`,
    ).rejects.toThrow(/re_portfolio_kind_check/u);

    const scopeDown = readFileSync(
      "drizzle/rollback/0093_real_estate_owner_scope.down.sql",
      "utf8",
    )
      .replace(/^BEGIN;$/mu, "")
      .replace(/^COMMIT;$/mu, "");
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(scopeDown));
      }),
    ).rejects.toThrow(/owner scope entries exist/u);
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql`delete from re_portfolio where kind = 'scope'`,
        );
        await transaction.execute(sql.raw(scopeDown));
        const scopeUp = readFileSync(
          "drizzle/0093_real_estate_owner_scope.sql",
          "utf8",
        );
        for (const statement of scopeUp.split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });

  it("rolls 0065 back and reapplies it, and refuses while an entry exists", async () => {
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql.raw(rollbackBody));
      }),
    ).rejects.toThrow(/owner portfolio entries exist/u);

    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(sql`delete from re_portfolio`);
        await transaction.execute(sql.raw(rollbackBody));
        const [absent] = await transaction.execute(
          sql`select to_regclass('public.re_portfolio') as name`,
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
