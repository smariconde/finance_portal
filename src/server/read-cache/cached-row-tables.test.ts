import { describe, expect, it } from "vitest";

import {
  CHECKPOINT_MIN_CHANGED_ROWS,
  createCachedRowTables,
  type RowCheckpointStore,
} from "./cached-row-tables";
import {
  applyRowDiff,
  rowsOf,
  type KnownRow,
  type RowSource,
  type RowTable,
} from "./row-diff";
import { createVersionedReadCache } from "./versioned-read-cache";

type Item = { readonly id: string; readonly seenAt: Date };

/** Una tabla de mentira: cada escritura mueve su versión. */
function harness(size: number) {
  const stored = new Map<string, number>();
  for (let index = 0; index < size; index += 1)
    stored.set(String(index).padStart(5, "0"), 0);
  let version = 1;
  const sent: number[] = [];
  const checkpoints = new Map<string, { shape: string; json: string }>();
  const errors: unknown[] = [];

  const source = (shape = "a"): RowSource<Item> => ({
    name: "items",
    shape,
    async read(known: readonly KnownRow[]) {
      const digests = new Map(known.map(({ key, digest }) => [key, digest]));
      const changed = [...stored]
        .filter(([key, value]) => digests.get(key) !== String(value))
        .map(([key, value]) => ({
          key,
          digest: String(value),
          row: { id: key, seenAt: new Date(value) },
        }));
      sent.push(changed.length);
      return {
        changed,
        removed: [...digests.keys()].filter((key) => !stored.has(key)),
      };
    },
    revive: (row) => {
      const { id, seenAt } = row as { id: string; seenAt: string };
      return { id, seenAt: new Date(seenAt) };
    },
  });

  const store: RowCheckpointStore = {
    async read({ name, shape }) {
      const found = checkpoints.get(name);
      return found?.shape === shape
        ? new Map(JSON.parse(found.json) as [string, never][])
        : null;
    },
    async save({ name, shape }, table) {
      checkpoints.set(name, { shape, json: JSON.stringify([...table]) });
    },
  };

  return {
    sent,
    errors,
    checkpoints,
    source,
    write(key: string, value: number | null) {
      if (value === null) stored.delete(key);
      else stored.set(key, value);
      version += 1;
    },
    expected: () =>
      [...stored]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([id, value]) => ({ id, seenAt: new Date(value) })),
    /** Una instancia nueva: caché vacía, misma base. */
    instance: (overrides: Partial<RowCheckpointStore> = {}) =>
      createCachedRowTables({
        cache: createVersionedReadCache({
          maxBytes: 1_000_000,
          readVersions: async (tables) =>
            new Map(tables.map((table) => [table, version])),
          measure: async (load) => ({ value: await load(), bytes: 1 }),
        }),
        checkpoints: { ...store, ...overrides },
        onCheckpointError: (error) => errors.push(error),
      }),
  };
}

const read = async (
  tables: ReturnType<typeof createCachedRowTables>,
  source: RowSource<Item>,
) => rowsOf(await tables.read(source, "re_listings"));

describe("applyRowDiff", () => {
  it("keeps unchanged rows as the same object and sorts by key", () => {
    const kept = { id: "b", seenAt: new Date(0) };
    const previous: RowTable<Item> = new Map([
      ["b", { digest: "1", row: kept }],
      ["c", { digest: "1", row: { id: "c", seenAt: new Date(0) } }],
    ]);
    const next = applyRowDiff(previous, {
      changed: [
        { key: "a", digest: "1", row: { id: "a", seenAt: new Date(0) } },
      ],
      removed: ["c"],
    });
    expect([...next.keys()]).toEqual(["a", "b"]);
    expect(next.get("b")!.row).toBe(kept);
    expect([...previous.keys()]).toEqual(["b", "c"]);
  });
});

describe("createCachedRowTables", () => {
  it("asks only for what changed after a write, an edit or a delete", async () => {
    const h = harness(300);
    const tables = h.instance();
    expect(await read(tables, h.source())).toEqual(h.expected());
    h.write("00007", 5);
    h.write("99999", 1);
    h.write("00003", null);
    expect(await read(tables, h.source())).toEqual(h.expected());
    await read(tables, h.source());
    expect(h.sent).toEqual([300, 2]);
  });

  it("starts a new instance from the checkpoint plus the difference", async () => {
    const h = harness(300);
    const first = h.instance();
    await read(first, h.source());
    expect(await first.saveCheckpoints()).toEqual(["items"]);
    h.write("00007", 5);
    h.write("00003", null);

    const rows = await read(h.instance(), h.source());
    expect(rows).toEqual(h.expected());
    expect(rows[0]!.seenAt).toBeInstanceOf(Date);
    expect(h.sent).toEqual([300, 1]);
  });

  it("ignores a checkpoint of another shape", async () => {
    const h = harness(300);
    const first = h.instance();
    await read(first, h.source("a"));
    await first.saveCheckpoints();
    await read(h.instance(), h.source("b"));
    expect(h.sent).toEqual([300, 300]);
  });

  it("renews the checkpoint only once it drifted far enough", async () => {
    const h = harness(300);
    const tables = h.instance();
    await read(tables, h.source());
    await tables.saveCheckpoints();
    const key = (index: number) => String(index).padStart(5, "0");
    for (let index = 0; index < CHECKPOINT_MIN_CHANGED_ROWS - 1; index += 1)
      h.write(key(index), 9);
    expect(await tables.saveCheckpoints()).toEqual([]);
    h.write(key(200), 9);
    expect(await tables.saveCheckpoints()).toEqual(["items"]);
  });

  it("reads everything when the checkpoint cannot be read", async () => {
    const h = harness(10);
    const tables = h.instance({
      read: () => Promise.reject(new Error("no table")),
    });
    expect(await read(tables, h.source())).toEqual(h.expected());
    expect(h.errors).toHaveLength(1);
  });
});
