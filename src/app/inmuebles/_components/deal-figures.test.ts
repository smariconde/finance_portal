import { describe, expect, it } from "vitest";

import { figuresOf, figuresText } from "./deal-figures";

describe("figuresText", () => {
  it("dice lo que se gana, el ROI con su plazo y el capital", () => {
    expect(
      figuresText({ investedUsd: 167_000, months: 6, profitUsd: 23_380 }),
    ).toBe("Ganás USD 23.380 · ROI 14 % en 6 meses · capital USD 167.000");
  });

  it("una pérdida se nombra y su ROI lleva el signo", () => {
    expect(
      figuresText({ investedUsd: 100_000, months: 8, profitUsd: -5_000 }),
    ).toBe("Perdés USD 5.000 · ROI −5 % en 8 meses · capital USD 100.000");
  });

  it("lo que renta dice lo que queda por año", () => {
    expect(figuresText({ investedUsd: 80_000, netYearUsd: 4_160 })).toBe(
      "Quedan USD 4.160 por año · ROI 5,2 % · capital USD 80.000",
    );
  });
});

describe("figuresOf", () => {
  it("una corrida anterior no las tiene y no se inventan", () => {
    const option = { kind: "flip" } as never;
    expect(figuresOf({ options: [option] }, "flip")).toBeNull();
    expect(figuresOf({ options: [] }, "flip")).toBeNull();
  });
});
