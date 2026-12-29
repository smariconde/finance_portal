import { describe, expect, it } from "vitest";

import { holdingLogoTicker } from "./cedear-company";

describe("holdingLogoTicker", () => {
  it("usa el ticker del registro cuando lo hay", () => {
    expect(
      holdingLogoTicker(
        { symbol: "SYNA", assetClass: "cedear" },
        { symbol: "SYNA", ticker: "SYN-A", sector: null, valued: false },
      ),
    ).toBe("SYN-A");
  });

  it("sin registro, un CEDEAR usa su símbolo, también si es de un ETF", () => {
    expect(
      holdingLogoTicker({ symbol: "SYNB", assetClass: "cedear" }, null),
    ).toBe("SYNB");
    expect(
      holdingLogoTicker({ symbol: "SPY", assetClass: "cedear_etf" }, null),
    ).toBe("SPY");
  });

  it("traduce o deja afuera los símbolos que en EE. UU. no son el mismo", () => {
    expect(
      holdingLogoTicker({ symbol: "BRKB", assetClass: "cedear" }, null),
    ).toBe("BRK-B");
    expect(
      holdingLogoTicker({ symbol: "SI", assetClass: "cedear" }, null),
    ).toBeNull();
  });

  it("un bono o una acción local no piden un logo", () => {
    for (const assetClass of ["government_bond", "stock", "fund"] as const)
      expect(
        holdingLogoTicker({ symbol: "SYN30", assetClass }, null),
      ).toBeNull();
  });
});
