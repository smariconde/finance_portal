import { describe, expect, it } from "vitest";

import type { DataVersionedTable } from "@/server/db/data-versioned-tables";

import {
  createVersionedReadCache,
  deepFreeze,
  estimateRetainedBytes,
  type VersionedReadCacheEvent,
} from "./versioned-read-cache";

function setup(options: { maxBytes?: number; bytes?: number } = {}) {
  const versions = new Map<DataVersionedTable, number | null>();
  const events: VersionedReadCacheEvent[] = [];
  const order: string[] = [];
  const cache = createVersionedReadCache({
    maxBytes: options.maxBytes ?? 1_000,
    async readVersions(tables) {
      order.push("versions");
      return new Map(
        tables.map((table) => [table, versions.get(table) ?? null]),
      );
    },
    async measure(load) {
      const value = await load();
      return { value, bytes: options.bytes ?? 10 };
    },
    onEvent: (event) => events.push(event),
  });
  return { cache, versions, events, order };
}

describe("createVersionedReadCache (F10-11)", () => {
  it("loads once and serves the same rows while the version holds", async () => {
    const { cache, events } = setup();
    let loads = 0;
    const read = () =>
      cache.read({
        dataset: "listing-store.readMarket",
        tables: ["re_listings"],
        load: async () => {
          loads += 1;
          return { rows: [loads] };
        },
      });

    expect(await read()).toEqual({ rows: [1] });
    expect(await read()).toEqual({ rows: [1] });
    expect(loads).toBe(1);
    expect(events.map((event) => event.outcome)).toEqual(["miss", "hit"]);
  });

  it("reads the version before the rows", async () => {
    const { cache, order } = setup();
    await cache.read({
      dataset: "d",
      tables: ["re_listings"],
      load: async () => {
        order.push("rows");
        return 1;
      },
    });
    expect(order).toEqual(["versions", "rows"]);
  });

  it("reloads when any of its tables moved, and only then", async () => {
    const { cache, versions } = setup();
    let loads = 0;
    const read = () =>
      cache.read({
        dataset: "d",
        tables: ["re_listings", "re_listing_revisions"],
        load: async () => ++loads,
      });

    await read();
    versions.set("security_prices", 7); // another table
    expect(await read()).toBe(1);
    versions.set("re_listing_revisions", 8);
    expect(await read()).toBe(2);
    expect(await read()).toBe(2);
  });

  it("keeps one entry per dataset and parameters", async () => {
    const { cache, versions } = setup();
    const read = (securityId: string) =>
      cache.read({
        dataset: "price.loadSeries",
        params: { securityId },
        tables: ["security_prices"],
        load: async () => securityId,
      });

    expect(await read("a")).toBe("a");
    expect(await read("b")).toBe("b");
    versions.set("security_prices", 1);
    await read("a");
    // The old version of "a" was replaced, not kept beside the new one.
    expect(cache.stats().entries).toBe(2);
  });

  it("shares one load between concurrent requests", async () => {
    const { cache, events } = setup();
    let loads = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const read = () =>
      cache.read({
        dataset: "d",
        tables: ["re_listings"],
        load: async () => {
          loads += 1;
          await gate;
          return "rows";
        },
      });

    const both = Promise.all([read(), read()]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    expect(await both).toEqual(["rows", "rows"]);
    expect(loads).toBe(1);
    expect(events.map((event) => event.outcome).sort()).toEqual([
      "miss",
      "shared",
    ]);
  });

  it("never stores a failed load", async () => {
    const { cache } = setup();
    let loads = 0;
    const read = () =>
      cache.read({
        dataset: "d",
        tables: ["re_listings"],
        load: async () => {
          loads += 1;
          if (loads === 1) throw new Error("database down");
          return "rows";
        },
      });

    await expect(read()).rejects.toThrow("database down");
    expect(await read()).toBe("rows");
    expect(cache.stats().entries).toBe(1);
  });

  it("evicts the least recently used entry past its byte budget", async () => {
    const { cache, events } = setup({ maxBytes: 25, bytes: 10 });
    const read = (key: string) =>
      cache.read({
        dataset: key,
        tables: ["re_listings"],
        load: async () => key,
      });

    await read("a");
    await read("b");
    await read("a"); // "a" is now the most recent
    await read("c"); // 30 > 25: "b" goes
    expect(cache.stats()).toEqual({ entries: 2, bytes: 20 });
    events.length = 0;
    await read("a");
    await read("b");
    expect(events.map((event) => event.outcome)).toEqual(["hit", "miss"]);
  });

  it("does not keep a read larger than the whole budget", async () => {
    const { cache } = setup({ maxBytes: 5, bytes: 10 });
    await cache.read({
      dataset: "d",
      tables: ["re_listings"],
      load: async () => "rows",
    });
    expect(cache.stats()).toEqual({ entries: 0, bytes: 0 });
  });

  it("freezes what it shares", async () => {
    const { cache } = setup();
    const rows = await cache.read({
      dataset: "d",
      tables: ["re_listings"],
      load: async () => [{ price: "100" }],
    });
    expect(() => {
      (rows as { price: string }[]).push({ price: "1" });
    }).toThrow(TypeError);
    expect(() => {
      (rows[0] as { price: string }).price = "1";
    }).toThrow(TypeError);
  });
});

describe("deepFreeze", () => {
  it("freezes values inside maps and sets, and survives cycles", () => {
    const inner = { value: 1 };
    const cycle: { self?: unknown } = {};
    cycle.self = cycle;
    const value = {
      map: new Map([["k", inner]]),
      set: new Set([{ value: 2 }]),
      cycle,
      date: new Date("2026-12-04T00:00:00Z"),
      bytes: new Uint8Array([1, 2]),
    };
    deepFreeze(value);
    expect(Object.isFrozen(inner)).toBe(true);
    expect(Object.isFrozen([...value.set][0])).toBe(true);
    expect(Object.isFrozen(cycle)).toBe(true);
    expect(value.date.toISOString()).toBe("2026-12-04T00:00:00.000Z");
    expect(value.bytes[0]).toBe(1);
  });
});

describe("createVersionedReadCache refresh (F15-05)", () => {
  it("builds the new value from the previous one and the tables that moved", async () => {
    const { cache, versions, events } = setup({ bytes: 4 });
    const seen: { previous: readonly number[]; changed: readonly string[] }[] =
      [];
    const read = () =>
      cache.read<readonly number[]>({
        dataset: "d",
        tables: ["security_prices", "price_events"],
        load: async () => [1, 2],
        refresh: async (previous, changed) => {
          seen.push({ previous, changed });
          return [...previous, previous.length + 1];
        },
      });

    expect(await read()).toEqual([1, 2]);
    versions.set("price_events", 3);
    expect(await read()).toEqual([1, 2, 3]);
    expect(await read()).toEqual([1, 2, 3]);
    expect(seen).toEqual([{ previous: [1, 2], changed: ["price_events"] }]);
    expect(events.map((event) => event.outcome)).toEqual([
      "miss",
      "delta",
      "hit",
    ]);
    // La medida es la del valor entero nuevo, no la de antes más algo.
    expect(cache.stats().bytes).toBe(4);
  });

  it("falls back to the whole read when refresh declines", async () => {
    const { cache, versions, events } = setup();
    let loads = 0;
    const read = () =>
      cache.read({
        dataset: "d",
        tables: ["security_prices"],
        load: async () => ++loads,
        refresh: async () => null,
      });

    await read();
    versions.set("security_prices", 2);
    expect(await read()).toBe(2);
    expect(events.map((event) => event.outcome)).toEqual(["miss", "miss"]);
  });

  it("never refreshes without a previous entry, and freezes what it builds", async () => {
    const { cache, versions } = setup();
    let refreshes = 0;
    const read = () =>
      cache.read<{ rows: number[] }>({
        dataset: "d",
        tables: ["security_prices"],
        load: async () => ({ rows: [1] }),
        refresh: async (previous) => {
          refreshes += 1;
          return { rows: [...previous.rows, 2] };
        },
      });

    await read();
    expect(refreshes).toBe(0);
    versions.set("security_prices", 2);
    const value = await read();
    expect(refreshes).toBe(1);
    expect(Object.isFrozen(value.rows)).toBe(true);
  });

  it("does not store a refresh that failed", async () => {
    const { cache, versions } = setup();
    let fail = true;
    const read = () =>
      cache.read({
        dataset: "d",
        tables: ["security_prices"],
        load: async () => 1,
        refresh: async () => {
          if (fail) throw new Error("tail_failed");
          return 2;
        },
      });

    await read();
    versions.set("security_prices", 2);
    await expect(read()).rejects.toThrow("tail_failed");
    fail = false;
    expect(await read()).toBe(2);
  });
});

describe("estimateRetainedBytes (F15-05)", () => {
  it("grows with the value, never with what else loaded at the same time", () => {
    const row = { marketDate: "2026-12-17", close: "100.5", currency: "USD" };
    const one = estimateRetainedBytes([row]);
    const many = estimateRetainedBytes(
      Array.from({ length: 100 }, () => ({ ...row })),
    );
    expect(one).toBeGreaterThan(0);
    expect(many).toBeGreaterThan(90 * (one - 32));
    expect(many).toBeLessThan(110 * one);
  });

  it("counts Maps, typed arrays and shared objects once", () => {
    const shared = { a: "x" };
    expect(
      estimateRetainedBytes(new Map([["k", [shared, shared]]])),
    ).toBeLessThan(
      estimateRetainedBytes(new Map([["k", [shared, { a: "x" }]]])),
    );
    expect(estimateRetainedBytes(new Uint8Array(1000))).toBe(1032);
    expect(estimateRetainedBytes(null)).toBe(0);
  });
});
