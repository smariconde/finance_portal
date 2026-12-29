import { describe, expect, it } from "vitest";

import {
  calendarYears,
  carryPeriod,
  presetFits,
  readPeriod,
  WHOLE,
  windowOf,
  withPeriod,
  type ReturnPreset,
} from "./returns-window";

const SPAN = { first: "2025-03-10", last: "2026-12-28" };
const read = (query: string) => readPeriod(new URLSearchParams(query), SPAN);

describe("el período del rendimiento", () => {
  it.each<[ReturnPreset, string]>([
    ["1m", "2026-11-28"],
    ["3m", "2026-09-28"],
    ["6m", "2026-06-28"],
    // El año empieza en el cierre del 31 de diciembre.
    ["anio", "2025-12-31"],
    ["1a", "2025-12-28"],
  ])("%s se mide desde el cierre del %s", (preset, base) => {
    expect(windowOf({ kind: "preset", preset }, SPAN)).toEqual({
      base,
      to: "2026-12-28",
    });
  });

  it("un mes desde el 31 cae en el último día del mes anterior", () => {
    expect(
      windowOf(
        { kind: "preset", preset: "1m" },
        { ...SPAN, last: "2027-03-31" },
      ),
    ).toMatchObject({ base: "2027-02-28" });
  });

  it("dos fechas entran enteras: parten del cierre de la víspera", () => {
    expect(
      windowOf({ kind: "dates", from: "2026-01-01", to: "2026-01-31" }, SPAN),
    ).toEqual({ base: "2025-12-31", to: "2026-01-31" });
  });

  it("lo que cubre toda la historia es «Todo»", () => {
    expect(windowOf(WHOLE, SPAN)).toBeNull();
    expect(
      windowOf({ kind: "dates", from: "2025-01-01", to: "2026-12-31" }, SPAN),
    ).toBeNull();
  });

  it("no ofrece un período más largo que la historia", () => {
    const short = { first: "2026-11-02", last: "2026-12-28" };
    expect(presetFits("1m", short)).toBe(true);
    expect(presetFits("3m", short)).toBe(false);
    expect(presetFits("anio", short)).toBe(false);
    expect(presetFits("todo", short)).toBe(true);
    expect(readPeriod(new URLSearchParams("periodo=3m"), short)).toEqual(WHOLE);
  });

  it("lee la dirección, y lo que no se entiende es «Todo»", () => {
    expect(read("periodo=6m")).toEqual({ kind: "preset", preset: "6m" });
    expect(read("desde=2026-01-01&hasta=2026-01-31")).toEqual({
      kind: "dates",
      from: "2026-01-01",
      to: "2026-01-31",
    });
    for (const query of [
      "",
      "periodo=siempre",
      "desde=2026-01-01",
      "desde=2026-02-01&hasta=2026-01-01",
      "desde=2026-02-30&hasta=2026-03-10",
      "desde=2027-01-01&hasta=2027-02-01",
      "desde=x&hasta=y",
    ])
      expect(read(query), query).toEqual(WHOLE);
  });

  it("cambiar el período conserva lo demás, y cambiar de vista, el período", () => {
    expect(
      withPeriod("?titular=a&periodo=1m", {
        kind: "dates",
        from: "2026-01-01",
        to: "2026-01-31",
      }),
    ).toBe("titular=a&desde=2026-01-01&hasta=2026-01-31");
    expect(withPeriod("?desde=1&hasta=2", WHOLE)).toBe("");
    const query = new URLSearchParams("titular=a&periodo=3m");
    expect(carryPeriod("/rendimiento?moneda=pesos", query)).toBe(
      "/rendimiento?moneda=pesos&periodo=3m",
    );
    expect(carryPeriod("/rendimiento", new URLSearchParams())).toBe(
      "/rendimiento",
    );
  });

  it("los años de la historia, el último primero", () => {
    expect(calendarYears(SPAN).map(({ year }) => year)).toEqual([
      "2026",
      "2025",
    ]);
  });
});
