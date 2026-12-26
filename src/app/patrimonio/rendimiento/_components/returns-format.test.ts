import { describe, expect, it } from "vitest";

import { axisAmount, gainOf, signedMoney } from "./returns-format";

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
});
