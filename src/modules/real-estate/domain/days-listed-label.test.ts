import { describe, expect, it } from "vitest";

import { daysListedLabel } from "./days-listed-label";

describe("daysListedLabel", () => {
  it("dice la cota que hay: al menos, exacto o entre dos días", () => {
    expect(daysListedLabel({ daysListed: 4, daysListedAtMost: null })).toBe(
      "≥ 4",
    );
    expect(daysListedLabel({ daysListed: 2, daysListedAtMost: 2 })).toBe("2");
    expect(daysListedLabel({ daysListed: 1, daysListedAtMost: 3 })).toBe("1–3");
  });
});
