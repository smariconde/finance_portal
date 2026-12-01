import { describe, expect, it } from "vitest";

import { typedAmount } from "./negotiation-labels";

describe("typedAmount", () => {
  it.each([
    ["95.000", "95000"],
    ["1.250.000", "1250000"],
    ["95.000,50", "95000.50"],
    ["95000,5", "95000.5"],
    ["95000.5", "95000.5"],
    ["95000", "95000"],
    [" 95 000 ", "95000"],
    ["007", "7"],
  ])("lee «%s» como %s", (text, expected) => {
    expect(typedAmount(text)).toBe(expected);
  });

  it.each(["", "0", "0,00", "-5", "95.00.0", "1e5", "abc", "95,123", "9.5000"])(
    "rechaza «%s»",
    (text) => {
      expect(typedAmount(text)).toBeNull();
    },
  );
});
