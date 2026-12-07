import { describe, expect, it } from "vitest";

import { unitLimitOf } from "./declared-unit-density";

const unitsOf = (pattern: string, land: number) => {
  const limit = unitLimitOf(pattern, land);
  return limit.status === "capped" ? limit.maxUnits : limit.status;
};

describe("unit-density-cordoba-1.0.0", () => {
  it.each([
    ["8256-G1", 449, 4],
    // Art. 42: 4,50 suma una.
    ["8256-G1", 450, 5],
    ["H1", 300, 3],
    // Art. 26: toda parcela admite dos.
    ["8256-F3", 300, 2],
    ["8256-J1", 450, 2],
    ["8256-F1", 1_000, 4],
    // La colectiva sube el tope desde su superficie.
    ["8256-F1", 2_500, 14],
    ["8256-F", 999, 4],
    ["8256-F", 1_000, 6],
    ["8256-F5", 800, 8],
    ["8256-J2", 900, 3],
  ])("%s con %d m²: %s", (pattern, land, expected) => {
    expect(unitsOf(pattern, land)).toBe(expected);
  });

  it("industrial o rural no admite departamentos, aunque falte el terreno", () => {
    for (const zone of ["L", "M", "N", "N1"])
      expect(unitsOf(`8256-${zone}`, Number.NaN)).toBe("no_housing");
  });

  it("separa sin tope de no leído", () => {
    expect(unitsOf("8256-D", 300)).toBe("uncapped");
    expect(unitsOf("8256-I", 300)).toBe("not_read");
    expect(unitsOf("8057-Perfil III", 300)).toBe("not_read");
    expect(unitsOf("8256-constructor", 300)).toBe("not_read");
    expect(unitsOf("8256-G1", 0)).toBe("not_read");
  });

  it("nombra la cloaca donde puede subir el tope", () => {
    expect(unitLimitOf("8256-F3", 600)).toMatchObject({ sewerMayRaise: true });
    expect(unitLimitOf("8256-G1", 600)).toMatchObject({ sewerMayRaise: false });
  });
});
