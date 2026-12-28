import { describe, expect, it } from "vitest";

import { amount, referenceTexts, signedAmount, usd } from "./projection-format";

const plain = (text: string) => text.replace(/\u00a0/gu, " ");

describe("projection format", () => {
  it("writes whole dollars and no negative zero", () => {
    expect(plain(usd(1234.6))).toBe("US$ 1.235");
    expect(plain(usd(-0.2))).toBe("US$ 0");
    expect(plain(usd(-1500))).toBe("−US$ 1.500");
    expect(amount(-20)).toBe("−20");
    expect([12, 0, -3].map(signedAmount)).toEqual(["+12", "0", "−3"]);
  });

  it("says what each reference is and leaves out the missing ones", () => {
    const texts = referenceTexts({
      sp500: { percent: 14.23, from: "2021-12-20", to: "2026-12-24" },
      expectedEquity: { percent: 8.33, year: "2025" },
      heldBonds: null,
      dollarNotes: 7.61,
      dollarFunds: { min: 1.5, max: 2.04 },
    });
    expect(plain(texts.equity)).toBe(
      "El S&P 500 con dividendos rindió 14,2 % por año desde el 20/12/2021. Damodaran espera 8,3 % (2025).",
    );
    expect(plain(texts.bonds)).toBe("La ON del medio del catálogo, 7,6 %.");
    expect(plain(texts.liquidity)).toBe(
      "Los fondos de liquidez en dólares rinden de 1,5 % a 2,0 %.",
    );
    const none = referenceTexts({
      sp500: null,
      expectedEquity: null,
      heldBonds: null,
      dollarNotes: null,
      dollarFunds: null,
    });
    expect([none.equity, none.bonds, none.liquidity]).toEqual(["", "", ""]);
  });
});
