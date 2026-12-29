import { describe, expect, it } from "vitest";

import {
  buildSavingsReturns,
  savingsDaysOf,
  type SavingsDay,
} from "./savings-returns";

const day = (
  on: string,
  valueUsd: string,
  netUsd: string | null = "0",
): SavingsDay => ({ on, valueUsd, netUsd });
const opening = (days: readonly SavingsDay[]) => {
  const result = buildSavingsReturns({ days, sp500: [] });
  if (!result.ok) throw new Error(result.gap);
  return result.returns;
};

describe("savingsDaysOf", () => {
  it("lo que cambió el valor y no la ganancia es lo que entró o salió", () => {
    const days = [
      { on: "2026-12-01", valueUsd: "1000", gainUsd: "0" },
      { on: "2026-12-02", valueUsd: "1010", gainUsd: "10" },
      { on: "2026-12-03", valueUsd: "1505", gainUsd: "5" },
      { on: "2026-12-04", valueUsd: "1405", gainUsd: "5" },
      { on: "2026-12-07", valueUsd: "9999", gainUsd: "5" },
    ];
    // El de hoy no entra: todavía se mueve.
    expect(savingsDaysOf(days, "2026-12-07")).toEqual([
      day("2026-12-01", "1000", "1000"),
      day("2026-12-02", "1010", "0"),
      day("2026-12-03", "1505", "500"),
      day("2026-12-04", "1405", "-100"),
    ]);
  });

  it("sin la ganancia de un día ni la del anterior, el aporte no se sabe", () => {
    expect(
      savingsDaysOf(
        [
          { on: "2026-12-01", valueUsd: "1000", gainUsd: null },
          { on: "2026-12-02", valueUsd: "1010", gainUsd: "10" },
          { on: "2026-12-03", valueUsd: "1012", gainUsd: "12" },
        ],
        "2026-12-07",
      ).map(({ netUsd }) => netUsd),
    ).toEqual([null, null, "0"]);
  });
});

describe("buildSavingsReturns", () => {
  // Miércoles a viernes, un fin de semana en el medio y lunes.
  const DAYS = [
    day("2026-12-02", "1000", "1000"),
    day("2026-12-03", "1100"),
    // Entran 1.100 al abrir: 2.200 → 2.310 es 5 %.
    day("2026-12-04", "2310", "1100"),
    day("2026-12-07", "2310"),
  ];

  it("un aporte no es una ganancia", () => {
    const all = opening(DAYS);
    // 1,10 × 1,05 − 1, y 2.310 − 2.100 aportados.
    expect(all.twr).toMatchObject({
      ok: true,
      period: expect.closeTo(0.155, 9),
    });
    expect(all).toMatchObject({ contributed: "2100.00", gain: "210.00" });
  });

  it("centavos de diferencia entre las dos series no son un aporte", () => {
    const noisy = DAYS.map((row) =>
      row.netUsd === "0" ? { ...row, netUsd: "4.99" } : row,
    );
    expect(opening(noisy)).toEqual(opening(DAYS));
  });

  it("antes de un día sin aporte conocido no se mide", () => {
    const returns = opening([
      day("2026-12-01", "1", null),
      day("2026-12-02", "1000", null),
      day("2026-12-03", "1100"),
    ]);
    expect(returns).toMatchObject({
      from: "2026-12-02",
      twr: { ok: true, period: expect.closeTo(0.1, 9) },
    });
  });

  it("un hueco largo no se rellena, y sin días no hay número", () => {
    expect(
      buildSavingsReturns({
        days: [day("2026-11-01", "1", "1"), day("2026-12-01", "2")],
        sp500: [],
      }),
    ).toEqual({ ok: false, gap: "missing_day" });
    expect(buildSavingsReturns({ days: [], sp500: [] })).toEqual({
      ok: false,
      gap: "no_history",
    });
  });
});
