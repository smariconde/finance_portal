import { describe, expect, it } from "vitest";

import {
  FIRST_THESIS_PROPOSAL,
  sameDefinition,
  thesisBarrios,
  thesisMatches,
  thesisRequestSchema,
} from "./real-estate-thesis";

const request = {
  thesisId: null,
  name: "  Casa   para vivir ",
  dealKind: "livein",
  barrios: ["juniors", "general paz", "juniors"],
  includeNeighbors: true,
  propertyTypes: ["ph", "house"],
  priceMinUsd: 50_000,
  priceMaxUsd: 150_000,
  almostWithin: 0.153,
  archived: false,
};

describe("real-estate-thesis-1.0.0", () => {
  it("normaliza nombre, barrios, tipos y umbral", () => {
    const parsed = thesisRequestSchema.parse(request);
    expect(parsed).toMatchObject({
      name: "Casa para vivir",
      barrios: ["general paz", "juniors"],
      propertyTypes: ["house", "ph"],
      almostWithin: 0.15,
    });
  });

  it("1.1.0 acepta «el mejor uso» y nada fuera de los casos", () => {
    expect(
      thesisRequestSchema.parse({ ...request, dealKind: "best_use" }).dealKind,
    ).toBe("best_use");
    expect(
      thesisRequestSchema.safeParse({ ...request, dealKind: "subdivide" })
        .success,
    ).toBe(false);
  });

  it("rechaza un rango invertido, campos de más y un nombre vacío", () => {
    expect(
      thesisRequestSchema.safeParse({
        ...request,
        priceMinUsd: 200_000,
      }).success,
    ).toBe(false);
    expect(
      thesisRequestSchema.safeParse({ ...request, url: "https://x" }).success,
    ).toBe(false);
    expect(
      thesisRequestSchema.safeParse({ ...request, name: "   " }).success,
    ).toBe(false);
    expect(
      thesisRequestSchema.safeParse({ ...request, barrios: [] }).success,
    ).toBe(false);
    expect(
      thesisRequestSchema.safeParse({ ...request, almostWithin: 0.9 }).success,
    ).toBe(false);
  });

  it("cubre los vecinos sólo si la tesis los pide y filtra tipo, barrio y rango", () => {
    const neighbors = new Map([["juniors", ["san vicente"]]]);
    const thesis = thesisRequestSchema.parse(request);
    const barrios = thesisBarrios(thesis, neighbors);
    expect([...barrios].sort()).toEqual([
      "general paz",
      "juniors",
      "san vicente",
    ]);
    expect(
      [
        ...thesisBarrios({ ...thesis, includeNeighbors: false }, neighbors),
      ].sort(),
    ).toEqual(["general paz", "juniors"]);
    const unit = {
      propertyType: "house" as const,
      barrio: "san vicente",
      priceUsd: 100_000,
    };
    expect(thesisMatches(thesis, barrios, unit)).toBe(true);
    expect(thesisMatches(thesis, barrios, { ...unit, priceUsd: 49_999 })).toBe(
      false,
    );
    expect(
      thesisMatches(thesis, barrios, { ...unit, propertyType: "apartment" }),
    ).toBe(false);
    expect(thesisMatches(thesis, barrios, { ...unit, barrio: null })).toBe(
      false,
    );
  });

  it("una revisión igual no cambia nada", () => {
    expect(
      sameDefinition(FIRST_THESIS_PROPOSAL, { ...FIRST_THESIS_PROPOSAL }),
    ).toBe(true);
    expect(
      sameDefinition(FIRST_THESIS_PROPOSAL, {
        ...FIRST_THESIS_PROPOSAL,
        archived: true,
      }),
    ).toBe(false);
  });
});
