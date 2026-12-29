import { describe, expect, it } from "vitest";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import { syntheticMovement } from "../infrastructure/synthetic-savings";

import { keyMovements, mergeCoverage, mergeMovements } from "./movement-merge";

const row = (on: string, ticket: number) =>
  syntheticMovement({
    tradedOn: on,
    text: `Boleto / ${String(ticket)} / COMPRA / 1 / SYNA / $`,
  });
const stored = (rows: Parameters<typeof keyMovements>[0]) =>
  keyMovements(rows).map((movement) => ({ ...movement, withdrawn: false }));
const DECEMBER = { from: "2026-12-01", to: "2026-12-29" };

describe("mergeMovements", () => {
  it("dos ventanas superpuestas cuentan cada movimiento una vez", () => {
    const rows = [row("2026-12-10", 1), row("2026-12-11", 2)];
    expect(
      mergeMovements(stored(rows), { ...DECEMBER, rows: [...rows].reverse() }),
    ).toEqual({ ok: true, add: [], withdraw: [] });
  });

  it("dos compras idénticas del mismo día siguen siendo dos", () => {
    const twice = [row("2026-12-10", 1), row("2026-12-10", 1)];
    const merged = mergeMovements([], { ...DECEMBER, rows: twice });
    expect(merged.ok && new Set(merged.add.map(({ key }) => key)).size).toBe(2);
  });

  it("retira lo que dejó de venir sólo si cae entero en la ventana", () => {
    const gone = row("2026-12-10", 1);
    const edge = {
      ...row("2026-12-29", 2),
      settledOn: "2026-12-30",
    };
    const before = row("2026-11-30", 3);
    const merged = mergeMovements(stored([gone, edge, before]), {
      ...DECEMBER,
      rows: [],
    });
    expect(merged).toEqual({
      ok: true,
      add: [],
      withdraw: [keyMovements([gone])[0]!.key],
    });
  });

  it("uno retirado que vuelve, se agrega", () => {
    const [back] = stored([row("2026-12-10", 1)]);
    expect(
      mergeMovements([{ ...back!, withdrawn: true }], {
        ...DECEMBER,
        rows: [back!.movement],
      }),
    ).toMatchObject({ ok: true, add: [{ key: back!.key }] });
  });

  it("una respuesta cortada no borra lo guardado", () => {
    const rows = [1, 2, 3, 4, 5].map((ticket) => row("2026-12-10", ticket));
    expect(
      mergeMovements(stored(rows), { ...DECEMBER, rows: rows.slice(0, 2) }),
    ).toEqual({ ok: false });
  });
});

describe("mergeCoverage", () => {
  const after = (day: string) => subtractDays(day, -1);
  const window = (from: string, to: string) => ({ from, to });
  it.each([
    [
      "la primera",
      null,
      ["2026-10-01", "2026-12-29"],
      ["2026-10-01", "2026-12-29"],
    ],
    [
      "una pegada, hacia atrás",
      ["2026-10-01", "2026-12-29"],
      ["2026-07-03", "2026-09-30"],
      ["2026-07-03", "2026-12-29"],
    ],
    [
      "una nueva, superpuesta",
      ["2026-10-01", "2026-12-20"],
      ["2026-12-06", "2026-12-29"],
      ["2026-10-01", "2026-12-29"],
    ],
    [
      "una nueva con un hueco reemplaza",
      ["2026-01-01", "2026-03-01"],
      ["2026-10-01", "2026-12-29"],
      ["2026-10-01", "2026-12-29"],
    ],
    [
      "una vieja con un hueco no cuenta",
      ["2026-10-01", "2026-12-29"],
      ["2026-01-01", "2026-03-01"],
      ["2026-10-01", "2026-12-29"],
    ],
  ] as const)("%s", (_name, before, read, expected) => {
    expect(
      mergeCoverage(
        before === null ? null : window(before[0], before[1]),
        window(read[0], read[1]),
        after,
      ),
    ).toEqual(window(expected[0], expected[1]));
  });
});
