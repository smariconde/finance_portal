import { readFileSync } from "node:fs";

import { inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseListingCapture } from "@/modules/real-estate/domain/listing-capture";
import {
  PRICE_CUTS_TWICE,
  SAME_HOUSE_THREE_AGENCIES,
} from "@/modules/real-estate/infrastructure/synthetic-listings";
import { createInMemoryListingStore } from "@/modules/real-estate/infrastructure/in-memory-listing-store";
import { createPostgresListingStore } from "@/server/db/postgres-listing-store";
import * as schema from "@/server/db/schema";

const client = postgres(process.env.DATABASE_TEST_URL!.trim(), {
  max: 4,
  onnotice: () => {},
});
const database = drizzle(client, { schema });
const RECORDED_AT = "2026-11-27T21:00:00.000Z";

const captures = PRICE_CUTS_TWICE.captures.map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});
const { source, externalId } = captures[0];
const houses = SAME_HOUSE_THREE_AGENCIES.captures.map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});

async function cleanup() {
  const rows = await database
    .select({ listingId: schema.reListings.listingId })
    .from(schema.reListings)
    .where(
      inArray(schema.reListings.externalId, [
        externalId,
        ...houses.map((house) => house.externalId),
      ]),
    );
  const ids = rows.map((row) => row.listingId);
  if (ids.length === 0) return;
  await database
    .delete(schema.reListingExclusions)
    .where(inArray(schema.reListingExclusions.listingId, ids));
  await database
    .delete(schema.reListingMatchDecisions)
    .where(inArray(schema.reListingMatchDecisions.listingA, ids));
  await database
    .delete(schema.reListingMatchDecisions)
    .where(inArray(schema.reListingMatchDecisions.listingB, ids));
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

beforeAll(cleanup);
afterAll(async () => {
  await cleanup();
  await client.end();
});

/**
 * El store de avisos (`F13-02`) contra PostgreSQL hace exactamente lo que su
 * doble en memoria: la misma regla del dominio, ida y vuelta exacta de los
 * decimales y los conjuntos, y la idempotencia de un reenvío.
 */
describe("PostgreSQL listing store (ADR 0089)", () => {
  it("aplica la cadena como el doble y la relee igual", async () => {
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();

    const outcomes = [];
    const expected = [];
    for (const capture of captures) {
      outcomes.push(await store.applyCapture(capture, RECORDED_AT));
      expected.push(await memory.applyCapture(capture, RECORDED_AT));
    }
    expect(outcomes).toEqual(expected);

    const stored = await store.readListing(source, externalId);
    const reference = await memory.readListing(source, externalId);
    expect(stored).toEqual(reference);

    // Por el enlace, como el doble (F15-15).
    const urls = ["https://nadie.example/x", reference!.canonicalUrl];
    expect(await store.findByUrl(urls)).toEqual({ source, externalId });
    expect(await memory.findByUrl(urls)).toEqual({ source, externalId });
    expect(await store.findByUrl(urls.slice(0, 1))).toBeNull();
    expect(await store.findByUrl([])).toBeNull();

    // Reenviar la última captura es `out_of_order` y no agrega revisiones.
    expect(await store.applyCapture(captures.at(-1)!, RECORDED_AT)).toBe(
      "out_of_order",
    );
    expect(
      (await store.readListing(source, externalId))?.revisions,
    ).toHaveLength(reference!.revisions.length);

    const recent = await store.listRecent(5);
    const mine = recent.find((listing) => listing.externalId === externalId);
    expect(mine?.latest).toEqual(reference!.revisions.at(-1));
  });

  it("da de baja y reactiva como el doble (F13-33)", async () => {
    const stores = [
      createPostgresListingStore(database),
      createInMemoryListingStore(),
    ];
    const { canonicalUrl } = captures.at(-1)!;
    const at = (minutes: number) =>
      new Date(
        Date.parse(captures.at(-1)!.capturedAt) + minutes * 60_000,
      ).toISOString();
    const removal = {
      source,
      canonicalUrl,
      evidence: "portal_not_found" as const,
      observedAt: at(10),
    };
    const listing = { source, externalId };
    const results = [];
    for (const store of stores) {
      for (const capture of captures)
        await store.applyCapture(capture, RECORDED_AT);
      const outcomes = [
        await store.applyRemoval(removal, at(10)),
        await store.applyRemoval(removal, at(10)),
        await store.applyRemoval(
          { ...removal, canonicalUrl: `${canonicalUrl}-otro` },
          at(10),
        ),
        await store.recordOwnerStatus({
          listing,
          status: "active",
          decidedAt: at(20),
        }),
        await store.recordOwnerStatus({
          listing,
          status: "removed",
          decidedAt: at(30),
        }),
        await store.recordOwnerStatus({
          listing,
          status: "removed",
          decidedAt: at(31),
        }),
      ];
      expect(outcomes).toEqual([
        "removed",
        "already_removed",
        "unknown_listing",
        "recorded",
        "recorded",
        "unchanged",
      ]);
      results.push(await store.readListing(source, externalId));
    }
    expect(results[0]).toEqual(results[1]);
    expect(results[0]?.revisions.at(-1)).toMatchObject({
      status: "removed",
      removalEvidence: "owner_declared",
    });
    await cleanup();
  });

  it("dos envíos simultáneos del mismo aviso nuevo dejan una sola revisión 1", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const results = await Promise.all([
      store.applyCapture(captures[0], RECORDED_AT),
      store.applyCapture(captures[0], RECORDED_AT),
    ]);
    expect([...results].sort()).toEqual(["new_listing", "out_of_order"]);
    expect(
      (await store.readListing(source, externalId))?.revisions,
    ).toHaveLength(1);
  });

  it("guarda las huellas aparte, sólo cuando cambian, y las decisiones como el doble (F13-05)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    for (const house of houses) {
      await store.applyCapture(house, RECORDED_AT);
      await memory.applyCapture(house, RECORDED_AT);
    }
    // La misma captura un día después: ni revisión ni huella nueva.
    const again = {
      ...houses[0],
      capturedAt: "2026-11-05T15:00:00.000Z",
    };
    expect(await store.applyCapture(again, RECORDED_AT)).toBe("seen");
    // Otra foto: huella nueva, sin revisión del aviso.
    expect(
      await store.applyCapture(
        {
          ...again,
          capturedAt: "2026-11-06T15:00:00.000Z",
          photoDhashes: ["1111111111111111"],
        },
        RECORDED_AT,
      ),
    ).toBe("seen");

    const [listing] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [houses[0].externalId]));
    const prints = await database
      .select()
      .from(schema.reListingPhotoFingerprints)
      .where(
        inArray(schema.reListingPhotoFingerprints.listingId, [
          listing.listingId,
        ]),
      );
    expect(prints.map((row) => row.revision).sort()).toEqual([1, 2]);

    const ref = (index: number) => ({
      source: houses[index].source,
      externalId: houses[index].externalId,
    });
    for (const target of [store, memory]) {
      expect(
        await target.recordMatchDecision({
          a: ref(2),
          b: ref(0),
          decision: "dismissed",
          decidedAt: RECORDED_AT,
        }),
      ).toBe("recorded");
      expect(
        await target.recordMatchDecision({
          a: ref(0),
          b: ref(2),
          decision: "dismissed",
          decidedAt: RECORDED_AT,
        }),
      ).toBe("unchanged");
    }

    const market = await store.readMarket();
    const mine = market.listings.filter((entry) =>
      houses.some((house) => house.externalId === entry.externalId),
    );
    expect(mine).toHaveLength(3);
    expect(
      mine.find((entry) => entry.externalId === houses[0].externalId)
        ?.photoDhashes,
    ).toEqual(["1111111111111111"]);
    expect(
      mine.every((entry) =>
        entry.revisions.every(
          (revision) => revision.facts.photoDhashes.length === 0,
        ),
      ),
    ).toBe(true);
    const decisions = market.decisions.filter((decision) =>
      houses.some((house) => house.externalId === decision.a.externalId),
    );
    expect(decisions).toHaveLength(1);
    expect(decisions[0].decision).toBe("dismissed");
  });

  it("guarda el número de alta una vez, fuera de las revisiones, como el doble (F13-16)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const [card, ...rest] = houses;
    // Primero una ficha, que no trae número.
    for (const target of [store, memory]) {
      await target.applyCapture({ ...card, portalSequence: null }, RECORDED_AT);
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2026-11-05T15:00:00.000Z",
          portalSequence: 701_832,
        },
        RECORDED_AT,
      );
      // Uno distinto después no lo reescribe.
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2026-11-06T15:00:00.000Z",
          portalSequence: 999_999,
        },
        RECORDED_AT,
      );
      for (const house of rest) await target.applyCapture(house, RECORDED_AT);
    }
    const read = async (target: typeof store) =>
      (await target.readMarket()).listings
        .filter((entry) =>
          houses.some((house) => house.externalId === entry.externalId),
        )
        .map((entry) => [entry.externalId, entry.portalSequence])
        .sort();
    expect(await read(store)).toEqual(await read(memory));
    expect(
      (await read(store)).find(([id]) => id === card.externalId)?.[1],
    ).toBe(701_832);
    const [row] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [card.externalId]));
    const revisions = await database
      .select()
      .from(schema.reListingRevisions)
      .where(inArray(schema.reListingRevisions.listingId, [row.listingId]));
    // El número no es un hecho: ninguna captura con número abrió revisión.
    expect(revisions).toHaveLength(1);
  });

  it("guarda la foto de la última página que la trajo, fuera de las revisiones (F13-18)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const [card] = houses;
    const photo = (name: string) =>
      `https://d1acdg20u0pmxj.cloudfront.net/listings/x/360x200/${name}.webp`;
    for (const target of [store, memory]) {
      const read = async () =>
        (await target.readMarket()).listings.find(
          (entry) => entry.externalId === card.externalId,
        )!;
      await target.applyCapture(
        { ...card, coverPhotoUrl: photo("a") },
        RECORDED_AT,
      );
      expect((await read()).coverPhotoUrl).toBe(photo("a"));
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2026-11-05T15:00:00.000Z",
          coverPhotoUrl: photo("b"),
        },
        RECORDED_AT,
      );
      // Una página sin foto legible no borra la que hay; una captura tardía
      // tampoco la mueve.
      await target.applyCapture(
        { ...card, capturedAt: "2026-11-06T15:00:00.000Z" },
        RECORDED_AT,
      );
      await target.applyCapture(
        {
          ...card,
          capturedAt: "2020-01-01T15:00:00.000Z",
          coverPhotoUrl: photo("c"),
        },
        RECORDED_AT,
      );
      expect((await read()).coverPhotoUrl).toBe(photo("b"));
      expect((await read()).revisions).toHaveLength(1);
    }
  });

  it("guarda lo que dice el vendedor fuera de las revisiones, como el doble (F15-01)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const [house] = houses;
    for (const target of [store, memory]) {
      const read = async () =>
        (await target.readMarket()).listings.find(
          (entry) => entry.externalId === house.externalId,
        )!;
      await target.applyCapture(house, RECORDED_AT);
      expect((await read()).sellerTags).toBeNull();
      // Una tarjeta suma; una ficha dice todo lo que hay.
      await target.applyCapture(
        {
          ...house,
          pageKind: "search_result",
          capturedAt: "2026-11-05T15:00:00.000Z",
          sellerTags: ["urgent"],
        },
        RECORDED_AT,
      );
      await target.applyCapture(
        {
          ...house,
          pageKind: "search_result",
          capturedAt: "2026-11-06T15:00:00.000Z",
          sellerTags: ["swap"],
        },
        RECORDED_AT,
      );
      expect((await read()).sellerTags).toEqual(["swap", "urgent"]);
      await target.applyCapture(
        {
          ...house,
          capturedAt: "2026-11-07T15:00:00.000Z",
          sellerTags: ["owner_direct"],
        },
        RECORDED_AT,
      );
      expect((await read()).sellerTags).toEqual(["owner_direct"]);
      // Una captura tardía no las mueve.
      await target.applyCapture(
        {
          ...house,
          capturedAt: "2020-01-01T15:00:00.000Z",
          sellerTags: [],
        },
        RECORDED_AT,
      );
      expect((await read()).sellerTags).toEqual(["owner_direct"]);
      expect((await read()).revisions).toHaveLength(1);
    }
  });

  it("guarda cómo se alquila fuera de las revisiones, como el doble (F15-16)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const rent = { ...houses[0], operation: "rent" as const };
    for (const target of [store, memory]) {
      const read = async () =>
        (await target.readMarket()).listings.find(
          (entry) => entry.externalId === rent.externalId,
        )!;
      const see = (day: string, own: object) =>
        target.applyCapture(
          { ...rent, capturedAt: `${day}T15:00:00.000Z`, ...own },
          RECORDED_AT,
        );
      await target.applyCapture(rent, RECORDED_AT);
      expect((await read()).rentalTerms).toBeNull();
      await see("2026-11-05", { rentalTerms: "furnished" });
      expect((await read()).rentalTerms).toBe("furnished");
      // Una página que no lo evaluó no mueve nada; tampoco una tardía.
      await see("2026-11-06", {});
      await see("2020-01-01", { rentalTerms: "temporary" });
      expect((await read()).rentalTerms).toBe("furnished");
      // El texto entero que ya no lo dice, lo borra.
      await see("2026-11-07", { rentalTerms: null });
      expect((await read()).rentalTerms).toBeNull();
      expect((await read()).revisions).toHaveLength(1);
    }
  });

  it("deshace 0092 y la vuelve a aplicar", async () => {
    const column = sql`select count(*)::int as n from information_schema.columns
      where table_name = 're_listings' and column_name = 'rental_terms'`;
    await expect(
      database.transaction(async (transaction) => {
        await transaction.execute(
          sql.raw(
            readFileSync(
              "drizzle/rollback/0092_real_estate_rental_terms.down.sql",
              "utf8",
            ).replace(/^(BEGIN|COMMIT);$/gm, ""),
          ),
        );
        expect(await transaction.execute(column)).toEqual([{ n: 0 }]);
        for (const statement of readFileSync(
          "drizzle/0092_real_estate_rental_terms.sql",
          "utf8",
        ).split("--> statement-breakpoint"))
          await transaction.execute(sql.raw(statement));
        expect(await transaction.execute(column)).toEqual([{ n: 1 }]);
        throw new Error("rollback-test-complete");
      }),
    ).rejects.toThrow("rollback-test-complete");
  });

  it("guarda propuestas y decisiones de exclusión fuera de las revisiones, como el doble (F13-26)", async () => {
    await cleanup();
    const store = createPostgresListingStore(database);
    const memory = createInMemoryListingStore();
    const [house, other, ...rest] = houses;
    const later = (minutes: number) =>
      new Date(Date.parse(house.capturedAt) + minutes * 60_000).toISOString();
    for (const target of [store, memory]) {
      // La ficha propone; la misma frase otra vez no escribe; una tarjeta sin
      // frase (ausente) no retira; una ficha sin frase (null) sí.
      await target.applyCapture(
        {
          ...house,
          saleObject: {
            reason: "business_goodwill",
            phrase: "fondo_de_comercio",
          },
        },
        RECORDED_AT,
      );
      await target.applyCapture(
        {
          ...house,
          capturedAt: later(10),
          saleObject: {
            reason: "business_goodwill",
            phrase: "fondo_de_comercio",
          },
        },
        RECORDED_AT,
      );
      await target.applyCapture(
        { ...house, capturedAt: later(20) },
        RECORDED_AT,
      );
      await target.applyCapture(
        {
          ...other,
          saleObject: { reason: "partial_price", phrase: "cuotas_restantes" },
        },
        RECORDED_AT,
      );
      await target.applyCapture(
        {
          ...other,
          capturedAt: new Date(
            Date.parse(other.capturedAt) + 3_600_000,
          ).toISOString(),
          saleObject: null,
        },
        RECORDED_AT,
      );
      for (const listing of rest)
        await target.applyCapture(listing, RECORDED_AT);
      expect(
        await target.recordExclusion({
          listing: house,
          entry: {
            basis: "owner",
            decision: "exclude",
            decidedAt: later(30),
          },
        }),
      ).toBe("recorded");
      expect(
        await target.recordExclusion({
          listing: house,
          entry: {
            basis: "owner",
            decision: "exclude",
            decidedAt: later(40),
          },
        }),
      ).toBe("unchanged");
      expect(
        await target.recordExclusion({
          listing: { source: house.source, externalId: "no-existe" },
          entry: { basis: "owner", decision: "include", decidedAt: later(40) },
        }),
      ).toBe("unknown_listing");
    }
    const read = async (target: typeof store) =>
      (await target.readMarket()).exclusions
        .filter((entry) =>
          houses.some((h) => h.externalId === entry.listing.externalId),
        )
        .map((entry) => [entry.listing.externalId, entry.latest] as const)
        .sort(([a], [b]) => a.localeCompare(b));
    expect(await read(store)).toEqual(await read(memory));
    const byId = new Map(await read(store));
    expect(byId.get(house.externalId)).toMatchObject({
      owner: { decision: "exclude" },
      rule: { decision: "propose", phrase: "fondo_de_comercio" },
    });
    expect(byId.get(other.externalId)).toMatchObject({
      owner: null,
      rule: { decision: "clear" },
    });

    const [row] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [house.externalId]));
    const chain = await database
      .select()
      .from(schema.reListingExclusions)
      .where(inArray(schema.reListingExclusions.listingId, [row.listingId]));
    // Una propuesta y una exclusión: la frase repetida y el «unchanged» no escriben.
    expect(chain.map((entry) => entry.revision).sort()).toEqual([1, 2]);
    // Qué se vende no es un hecho: las dos capturas con señal no abrieron revisión.
    const revisions = await database
      .select()
      .from(schema.reListingRevisions)
      .where(inArray(schema.reListingRevisions.listingId, [row.listingId]));
    expect(revisions).toHaveLength(1);
  });

  it("la base rechaza una propuesta sin frase y una exclusión del owner con motivo (F13-26)", async () => {
    const [row] = await database
      .select()
      .from(schema.reListings)
      .where(inArray(schema.reListings.externalId, [houses[0].externalId]));
    const base = {
      listingId: row.listingId,
      revision: 99,
      decidedAt: new Date(RECORDED_AT),
      recordedAt: new Date(RECORDED_AT),
    };
    await expect(
      database.insert(schema.reListingExclusions).values({
        ...base,
        basis: "rule",
        decision: "propose",
        reason: "business_goodwill",
        ruleVersion: "sale-object-1.0.0",
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.reListingExclusions).values({
        ...base,
        basis: "owner",
        decision: "exclude",
        reason: "business_goodwill",
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.reListingExclusions).values({
        ...base,
        basis: "rule",
        decision: "propose",
        reason: "other",
        phrase: "x",
        ruleVersion: "sale-object-1.0.0",
      }),
    ).rejects.toThrow();
  });
});
