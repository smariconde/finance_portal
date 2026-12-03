import { describe, expect, it } from "vitest";

import { SALE_OBJECT_PHRASES } from "@/modules/real-estate/domain/sale-object";

import { SALE_OBJECT_PHRASE_LABELS } from "./exclusion-labels";

describe("exclusion labels (F13-26)", () => {
  it("names every phrase the rule can propose, and nothing else", () => {
    expect(Object.keys(SALE_OBJECT_PHRASE_LABELS).sort()).toEqual(
      [...SALE_OBJECT_PHRASES].sort(),
    );
  });
});
