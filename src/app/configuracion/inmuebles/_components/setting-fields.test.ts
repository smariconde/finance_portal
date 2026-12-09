import { describe, expect, it } from "vitest";

import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  NO_SETTINGS,
} from "@/modules/real-estate/domain/deal-settings";

import {
  parseSetting,
  settingChanges,
  settingLabel,
  settingRange,
  settingText,
} from "./setting-fields";

describe("settingText y parseSetting", () => {
  it.each(DEAL_PARAMETER_KEYS)(
    "%s se escribe y se vuelve a leer igual, con sus bordes",
    (key) => {
      const { default: value, min, max } = DEAL_PARAMETER_SPECS[key];
      for (const number of [value, min, max])
        expect(parseSetting(key, settingText(key, number))).toBe(number);
    },
  );

  it("acepta coma o punto decimal y miles con punto", () => {
    expect(parseSetting("buyCost", "3,5")).toBe(0.035);
    expect(parseSetting("buyCost", "3.5")).toBe(0.035);
    expect(parseSetting("buyCost", " 4 ")).toBe(0.04);
    expect(parseSetting("iccArsPerM2", "1.066.368,8")).toBe(1066368.8);
    expect(parseSetting("iccArsPerM2", "1066368,8")).toBe(1066368.8);
  });

  it("lo que no es un número o se va de rango no vale", () => {
    for (const text of ["", "cinco", "5 %", "-5", "1e3", "31"])
      expect(parseSetting("rentYield", text)).toBeNull();
  });

  it("dice el valor y el rango con su unidad", () => {
    expect(settingLabel("rentYield", 0.05)).toBe("5 %");
    expect(settingRange("rentYield")).toBe("Entre 1 y 30 %");
    expect(settingLabel("worksSystems", 0.45)).toBe("0,45 × ICC");
  });
});

describe("settingChanges", () => {
  it("nombra lo que se movió y nada más", () => {
    expect(settingChanges(NO_SETTINGS, NO_SETTINGS)).toEqual([]);
    expect(
      settingChanges(NO_SETTINGS, {
        ...NO_SETTINGS,
        values: { rentYield: 0.06, iccArsPerM2: 1_100_000 },
        iccMonth: "2026-11",
        off: ["parking"],
      }),
    ).toEqual([
      { label: "Renta por año", from: "5 %", to: "6 %" },
      {
        label: "ICC-Córdoba",
        from: "1.066.368,8 $/m²",
        to: "1.100.000 $/m²",
      },
      { label: "Mes del ICC", from: "2026-10", to: "2026-11" },
      { label: "Playa", from: "sí", to: "no" },
    ]);
  });

  it("volver al portal también es un cambio", () => {
    expect(
      settingChanges(
        { ...NO_SETTINGS, values: { almostWithin: 0.2 } },
        NO_SETTINGS,
      ),
    ).toEqual([
      { label: "A negociar bajando hasta", from: "20 %", to: "15 %" },
    ]);
  });
});
