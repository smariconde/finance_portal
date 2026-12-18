import { describe, expect, it } from "vitest";

import {
  refreshByTail,
  tailCursorsOf,
  type TailShape,
  type TailSource,
} from "./tail-merge";

type Row = {
  readonly series: string;
  readonly at: string;
  readonly revision: number;
  readonly value: number;
  supersededAt: string | null;
};

const shape: TailShape<Row> = {
  partitionOf: (row) => row.series,
  atOf: (row) => row.at,
  isSuperseded: (row) => row.supersededAt !== null,
  compare: (left, right) =>
    left.series.localeCompare(right.series) ||
    left.at.localeCompare(right.at) ||
    left.revision - right.revision,
};

/** Una tabla en memoria con las invariantes de las reales. */
function table() {
  const rows: Row[] = [];
  let tailReads = 0;
  const reloads: string[][] = [];
  const snapshot = () => rows.map((row) => ({ ...row }));
  const source: TailSource<Row> = {
    async readTail(cursors) {
      tailReads += 1;
      const now = snapshot();
      const counts = new Map<string, { rows: number; superseded: number }>();
      const tail: Row[] = [];
      for (const { partition, after } of cursors) {
        for (const row of now.filter((item) => item.series === partition)) {
          if (after !== null && row.at <= after) {
            const count = counts.get(partition) ?? { rows: 0, superseded: 0 };
            counts.set(partition, {
              rows: count.rows + 1,
              superseded: count.superseded + (row.supersededAt ? 1 : 0),
            });
          } else tail.push(row);
        }
      }
      return { counts, tail };
    },
    async readPartitions(partitions) {
      reloads.push([...partitions]);
      return snapshot()
        .filter((row) => partitions.includes(row.series))
        .sort(shape.compare);
    },
  };
  return {
    source,
    full: (partitions: readonly string[]) =>
      snapshot()
        .filter((row) => partitions.includes(row.series))
        .sort(shape.compare),
    insert(series: string, at: string, value: number) {
      const open = rows.find(
        (row) => row.series === series && row.at === at && !row.supersededAt,
      );
      const revision = open ? open.revision + 1 : 0;
      if (open) open.supersededAt = `${at}T12:00:00Z#${revision}`;
      rows.push({ series, at, revision, value, supersededAt: null });
    },
    stats: () => ({ tailReads, reloads }),
  };
}

describe("tailCursorsOf (F15-05)", () => {
  it("names the last stored date and counts per partition", () => {
    const rows: Row[] = [
      {
        series: "a",
        at: "2026-01-02",
        revision: 0,
        value: 1,
        supersededAt: "x",
      },
      {
        series: "a",
        at: "2026-01-02",
        revision: 1,
        value: 2,
        supersededAt: null,
      },
      {
        series: "a",
        at: "2026-01-01",
        revision: 0,
        value: 3,
        supersededAt: null,
      },
    ];
    const { cursors, expected } = tailCursorsOf(rows, ["a", "b", "a"], shape);
    expect(cursors).toEqual([
      { partition: "a", after: "2026-01-02" },
      { partition: "b", after: null },
    ]);
    expect(expected.get("a")).toEqual({ rows: 3, superseded: 1 });
    expect(expected.has("b")).toBe(false);
  });
});

describe("refreshByTail (F15-05)", () => {
  it("adds only the new dates when nothing before them moved", async () => {
    const db = table();
    db.insert("a", "2026-01-01", 1);
    db.insert("b", "2026-01-01", 2);
    const previous = db.full(["a", "b"]);
    db.insert("a", "2026-01-02", 3);
    db.insert("c", "2026-01-02", 9); // otra partición: no entra

    const next = await refreshByTail({
      previous,
      partitions: ["a", "b"],
      shape,
      source: db.source,
    });
    expect(next).toEqual(db.full(["a", "b"]));
    expect(db.stats().reloads).toEqual([]);
  });

  it("reloads a partition whose past was revised", async () => {
    const db = table();
    db.insert("a", "2026-01-01", 1);
    db.insert("a", "2026-01-02", 2);
    db.insert("b", "2026-01-01", 5);
    const previous = db.full(["a", "b"]);
    db.insert("a", "2026-01-01", 10); // revisión de un punto viejo
    db.insert("b", "2026-01-03", 6);

    const next = await refreshByTail({
      previous,
      partitions: ["a", "b"],
      shape,
      source: db.source,
    });
    expect(next).toEqual(db.full(["a", "b"]));
    expect(db.stats().reloads).toEqual([["a"]]);
  });

  it("reloads a partition completed backwards", async () => {
    const db = table();
    db.insert("a", "2026-01-05", 1);
    const previous = db.full(["a"]);
    db.insert("a", "2025-12-01", 0); // historial más largo hacia atrás

    const next = await refreshByTail({
      previous,
      partitions: ["a"],
      shape,
      source: db.source,
    });
    expect(next).toEqual(db.full(["a"]));
    expect(db.stats().reloads).toEqual([["a"]]);
  });

  it("reads a partition that had nothing as all tail", async () => {
    const db = table();
    const previous = db.full(["a"]);
    db.insert("a", "2026-01-01", 1);
    const next = await refreshByTail({
      previous,
      partitions: ["a"],
      shape,
      source: db.source,
    });
    expect(next).toEqual(db.full(["a"]));
    expect(db.stats().reloads).toEqual([]);
  });

  it("always equals the whole read over seeded random histories", async () => {
    let seed = 20261218;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const dayOf = (index: number) =>
      new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10);
    const partitions = ["a", "b", "c"];

    for (let trial = 0; trial < 200; trial += 1) {
      const db = table();
      const tip = new Map(partitions.map((p) => [p, 10]));
      for (let step = 0; step < 15; step += 1) {
        const p = partitions[Math.floor(random() * 3)]!;
        db.insert(p, dayOf(Math.floor(random() * 10)), step);
      }
      let previous = db.full(["a", "b"]);
      for (let round = 0; round < 4; round += 1) {
        for (let step = 0; step < 5; step += 1) {
          const p = partitions[Math.floor(random() * 3)]!;
          const roll = random();
          // Sobre todo días nuevos; a veces revisiones o historia hacia atrás.
          const day =
            roll < 0.7
              ? tip.get(p)! + 1
              : roll < 0.85
                ? Math.floor(random() * tip.get(p)!)
                : -1 - Math.floor(random() * 5);
          if (day > tip.get(p)!) tip.set(p, day);
          db.insert(p, dayOf(day), 100 + step);
        }
        previous = await refreshByTail({
          previous,
          partitions: ["a", "b"],
          shape,
          source: db.source,
        });
        expect(previous).toEqual(db.full(["a", "b"]));
      }
    }
  });
});
