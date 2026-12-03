import { describe, expect, it } from "vitest";

import { marginText } from "./best-use-verdict";

describe("marginText", () => {
  it("escribe el signo y redondea a puntos enteros", () => {
    expect(marginText(0.1234)).toBe("+12 %");
    expect(marginText(-0.081)).toBe("−8 %");
    expect(marginText(0)).toBe("0 %");
  });

  it("desde −100 % ninguna baja cierra", () => {
    expect(marginText(-1)).toBe("no cierra");
    expect(marginText(-1.67)).toBe("no cierra");
  });
});
