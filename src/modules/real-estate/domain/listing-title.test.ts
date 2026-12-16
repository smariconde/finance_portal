import { describe, expect, it } from "vitest";

import { CLEAN_TITLE, titleMarks } from "./listing-title";

describe("listing-title-1.0.0", () => {
  it("boleto y posesión marcan el veredicto; posesión primero", () => {
    expect(titleMarks(["boleto_only"])).toEqual({
      verdictMark: "boleto_only",
      succession: false,
    });
    expect(titleMarks(["boleto_only", "possession"]).verdictMark).toBe(
      "possession",
    );
  });

  it("la sucesión lleva su marca; escriturado o apto crédito, ninguna", () => {
    expect(titleMarks(["succession", "deed"])).toEqual({
      verdictMark: null,
      succession: true,
    });
    expect(titleMarks(["deed", "credit_eligible"])).toEqual(CLEAN_TITLE);
  });
});
