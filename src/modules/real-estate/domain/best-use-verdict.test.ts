import { describe, expect, it } from "vitest";

import type { BestUse } from "./best-use";
import { bestUseVerdict, marginHeadline, priceGauge } from "./best-use-verdict";

function use(
  passes: boolean,
  requiredDrop: number,
  almostWithin = 0.15,
): BestUse {
  return {
    best: {
      stress: { status: "computed", passes, requiredDrop, almostWithin },
    },
  } as unknown as BestUse;
}

describe("bestUseVerdict", () => {
  it("separa pasa, casi, no y sin negocio, con el umbral incluido", () => {
    expect(bestUseVerdict(use(true, 0))).toBe("passes");
    expect(bestUseVerdict(use(false, 0.15))).toBe("almost");
    expect(bestUseVerdict(use(false, 0.151))).toBe("no");
    expect(bestUseVerdict(use(false, 0.151), 0.2)).toBe("almost");
    // Sin el umbral de una tesis manda el del owner.
    expect(bestUseVerdict(use(false, 0.151, 0.2))).toBe("almost");
    expect(bestUseVerdict(use(false, 0.15, 0.1))).toBe("no");
    expect(bestUseVerdict({ best: null } as unknown as BestUse)).toBe("none");
    expect(bestUseVerdict(null)).toBe("none");
  });
});

describe("priceGauge", () => {
  it("mide las dos cifras desde cero en la misma escala", () => {
    const gauge = priceGauge(100, 50);
    expect(gauge.max / gauge.price).toBeCloseTo(0.5, 12);
    expect(gauge.price).toBeLessThan(100);
    const spare = priceGauge(50, 100);
    expect(spare.max).toBeLessThan(100);
    expect(spare.price).toBeLessThan(spare.max);
  });

  it("un máximo negativo queda en cero y nada sale de la barra", () => {
    expect(priceGauge(100, -400).max).toBe(0);
    expect(priceGauge(0, -1)).toEqual({ price: 0, max: 0 });
  });
});

describe("marginHeadline", () => {
  it("dice hasta dónde se puede pagar o cuánto hay que bajar", () => {
    expect(marginHeadline(0.1234)).toBe("Hasta +12 %");
    expect(marginHeadline(-0.081)).toBe("Bajar 8 %");
  });

  it("sin un punto entero de diferencia no inventa uno", () => {
    expect(marginHeadline(0)).toBe("Cierra justo");
    expect(marginHeadline(0.004)).toBe("Cierra justo");
    expect(marginHeadline(-0.003)).toBe("Bajar <1 %");
  });

  it("desde −100 % ninguna baja cierra", () => {
    expect(marginHeadline(-1)).toBe("No cierra");
    expect(marginHeadline(-1.67)).toBe("No cierra");
  });
});
