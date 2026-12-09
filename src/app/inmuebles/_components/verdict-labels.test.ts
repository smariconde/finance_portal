import { describe, expect, it } from "vitest";

import type { BestUse } from "@/modules/real-estate/domain/best-use";
import type { DealStress } from "@/modules/real-estate/domain/deal-stress";

import {
  marginHeadline,
  noBusinessText,
  stressHeadline,
  yieldText,
} from "./verdict-labels";

describe("marginHeadline", () => {
  it("dice lo que sobra o lo que hay que bajar", () => {
    expect(marginHeadline(0.1234)).toBe("Margen 12 %");
    expect(marginHeadline(0)).toBe("Margen 0 %");
    expect(marginHeadline(-0.081)).toBe("Bajar 8 %");
  });

  it("una baja chica no se redondea a nada", () => {
    expect(marginHeadline(-0.003)).toBe("Bajar <1 %");
  });

  it("desde −100 % ninguna baja cierra", () => {
    expect(marginHeadline(-1)).toBe("No cierra");
    expect(marginHeadline(-1.67)).toBe("No cierra");
  });
});

describe("stressHeadline", () => {
  const stress = (rentYield: number | null) =>
    ({
      status: "computed",
      priceUsd: 100_000,
      strict: { maxPurchaseUsd: 120_000 },
      rentYield,
    }) as unknown as Extract<DealStress, { status: "computed" }>;

  it("alquilar dice lo que rinde y lo demás, su margen", () => {
    expect(stressHeadline(stress(0.0567))).toBe("Rinde 5,7 % neto");
    expect(stressHeadline(stress(null))).toBe("Margen 20 %");
    expect(yieldText(0.05)).toBe("5 %");
  });
});

describe("noBusinessText", () => {
  it("prefiere el motivo que dice algo del inmueble", () => {
    const use = {
      discarded: [
        { kind: "flip", reason: "not_applicable" },
        { kind: "develop", reason: "zoning_unknown" },
      ],
    } as unknown as BestUse;
    expect(noBusinessText(use)).toBe("Zona desconocida");
    expect(noBusinessText(null)).toBe("Sin caso");
  });
});
