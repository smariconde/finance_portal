import { describe, expect, it } from "vitest";

import {
  exclusionStateOf,
  ownerEntryChanges,
  planRuleEntry,
  type ExclusionEntry,
} from "./listing-exclusion";

const T1 = "2026-12-03T12:00:00.000Z";
const T2 = "2026-12-04T12:00:00.000Z";

const propose: Extract<ExclusionEntry, { basis: "rule" }> = {
  basis: "rule",
  decision: "propose",
  reason: "business_goodwill",
  phrase: "fondo_de_comercio",
  ruleVersion: "sale-object-1.0.0",
  decidedAt: T1,
};

describe("listing-exclusion-1.0.0", () => {
  it("reads nothing when nobody said anything", () => {
    expect(exclusionStateOf({ owner: null, rule: null })).toBeNull();
  });

  it("never excludes on a proposal alone", () => {
    expect(exclusionStateOf({ owner: null, rule: propose })).toEqual({
      status: "proposed",
      proposal: {
        reason: "business_goodwill",
        phrase: "fondo_de_comercio",
        proposedAt: T1,
      },
    });
  });

  it("lets the owner win over the rule either way", () => {
    expect(
      exclusionStateOf({
        owner: {
          basis: "owner",
          decision: "exclude",
          reason: "partial_price",
          decidedAt: T2,
        },
        rule: propose,
      }),
    ).toMatchObject({ status: "excluded", reason: "partial_price" });
    expect(
      exclusionStateOf({
        owner: { basis: "owner", decision: "include", decidedAt: T2 },
        rule: propose,
      }),
    ).toMatchObject({
      status: "kept",
      proposal: { phrase: "fondo_de_comercio" },
    });
  });

  it("drops a cleared proposal", () => {
    expect(
      exclusionStateOf({
        owner: null,
        rule: {
          basis: "rule",
          decision: "clear",
          ruleVersion: "sale-object-1.0.0",
          decidedAt: T2,
        },
      }),
    ).toBeNull();
  });

  describe("planRuleEntry", () => {
    const signal = {
      reason: "business_goodwill",
      phrase: "fondo_de_comercio",
    } as const;

    it("writes nothing when the capture did not read the text", () => {
      expect(planRuleEntry(propose, undefined, T2)).toBeNull();
      expect(planRuleEntry(null, undefined, T2)).toBeNull();
    });

    it("proposes once and not again for the same phrase", () => {
      expect(planRuleEntry(null, signal, T1)).toMatchObject({
        decision: "propose",
        phrase: "fondo_de_comercio",
        decidedAt: T1,
      });
      expect(planRuleEntry(propose, signal, T2)).toBeNull();
    });

    it("proposes again when the phrase changes", () => {
      expect(
        planRuleEntry(
          propose,
          { reason: "partial_price", phrase: "cuotas_restantes" },
          T2,
        ),
      ).toMatchObject({ decision: "propose", reason: "partial_price" });
    });

    it("clears a proposal only from a text read without a phrase", () => {
      expect(planRuleEntry(propose, null, T2)).toMatchObject({
        decision: "clear",
        decidedAt: T2,
      });
      expect(planRuleEntry(null, null, T2)).toBeNull();
    });
  });

  describe("ownerEntryChanges", () => {
    const exclude = (reason: "other" | "partial_price") =>
      ({ basis: "owner", decision: "exclude", reason, decidedAt: T2 }) as const;
    const include = {
      basis: "owner",
      decision: "include",
      decidedAt: T2,
    } as const;

    it("records an exclusion, a new reason and an undo", () => {
      expect(ownerEntryChanges(null, exclude("other"))).toBe(true);
      expect(
        ownerEntryChanges(exclude("other"), exclude("partial_price")),
      ).toBe(true);
      expect(ownerEntryChanges(exclude("other"), include)).toBe(true);
    });

    it("records nothing that is already in force", () => {
      expect(ownerEntryChanges(exclude("other"), exclude("other"))).toBe(false);
      expect(ownerEntryChanges(include, include)).toBe(false);
    });

    it("records a first «it is a sale», which dismisses a proposal", () => {
      expect(ownerEntryChanges(null, include)).toBe(true);
    });
  });
});
