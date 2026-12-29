import { describe, expect, it } from "vitest";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import {
  axisAmount,
  dateTicks,
  gainOf,
  signedMoney,
  tablePoints,
} from "./returns-format";

const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe("los importes del rendimiento", () => {
  it("el signo va antes de la moneda", () => {
    expect(plain(signedMoney("USD", "120.4"))).toBe("+US$ 120");
    expect(plain(signedMoney("ARS", "-80"))).toMatch(/^[-−]\$ 80$/u);
    expect(plain(signedMoney("USD", "0.00"))).toBe("US$ 0");
  });
  it("el eje no lleva decimales de más", () => {
    expect(axisAmount(3000)).toBe("3.000");
    expect(plain(axisAmount(12_000_000))).toBe("12 millones");
    expect(plain(axisAmount(1_500_000))).toMatch(/^1,5 mill/u);
  });
  it("lo ganado se resta en centavos", () => {
    expect(gainOf({ on: "", value: "0.30", contributed: "0.10" })).toBe("0.20");
  });
  const daysUntil = (last: string, count: number) =>
    Array.from({ length: count }, (_, index) =>
      subtractDays(last, count - 1 - index),
    );
  const marks = (count: number) => {
    const { ticks, format } = dateTicks(daysUntil("2026-12-28", count));
    return ticks.map(format);
  };
  it("el eje marca semanas en un mes, y comienzos de mes en lo largo", () => {
    expect(marks(31)).toEqual(["28/11", "05/12", "12/12", "19/12", "26/12"]);
    expect(marks(182)).toEqual([
      "jul 26",
      "ago 26",
      "sep 26",
      "oct 26",
      "nov 26",
      "dic 26",
    ]);
    // Dos años y medio: por trimestre.
    expect(marks(900).slice(0, 3)).toEqual(["oct 24", "ene 25", "abr 25"]);
  });
  it.each([2, 31, 92, 100, 101, 366, 930, 3650])(
    "con %i días no amontona marcas",
    (count) => {
      const { length } = marks(count);
      expect(length).toBeGreaterThan(0);
      expect(length).toBeLessThanOrEqual(12);
    },
  );
  it("la tabla va por semana en un período corto, y siempre trae el último día", () => {
    const table = (count: number) =>
      tablePoints(
        daysUntil("2026-12-28", count).map((on) => ({
          on,
          value: "1",
          contributed: "1",
        })),
      ).map(({ on }) => on);
    expect(table(15)).toEqual(["2026-12-18", "2026-12-25", "2026-12-28"]);
    expect(table(120).slice(-2)).toEqual(["2026-11-30", "2026-12-28"]);
  });
});
