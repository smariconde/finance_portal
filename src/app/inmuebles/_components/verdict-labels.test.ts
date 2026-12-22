import { describe, expect, it } from "vitest";

import type { BestUse } from "@/modules/real-estate/domain/best-use";
import type { DealStress } from "@/modules/real-estate/domain/deal-stress";

import { noBusinessText, stressHeadline, yieldText } from "./verdict-labels";

describe("stressHeadline", () => {
  const stress = (rentYield: number | null) =>
    ({
      status: "computed",
      priceUsd: 100_000,
      strict: { maxPurchaseUsd: 120_000 },
      rentYield,
    }) as unknown as Extract<DealStress, { status: "computed" }>;

  it("alquilar dice lo que rinde y lo demás, hasta dónde cierra", () => {
    expect(stressHeadline(stress(0.0567))).toBe("Rinde 5,7 % neto");
    expect(stressHeadline(stress(null))).toBe("Hasta +20 %");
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
