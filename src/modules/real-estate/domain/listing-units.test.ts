import { describe, expect, it } from "vitest";

import type { DedupMatch } from "./listing-dedup";
import { listingUnits, orderedPair, pairKey } from "./listing-units";

const EVIDENCE = {
  photosInCommon: 2,
  descriptionMatch: false,
  surfaceMatch: true,
  samePrice: false,
  pinDistanceM: 0,
  roomsMatch: true,
};

const match = (
  a: string,
  b: string,
  verdict: DedupMatch["verdict"],
): DedupMatch => ({
  a,
  b,
  score: verdict === "affirmed" ? 1 : 0.5,
  verdict,
  evidence: EVIDENCE,
});

describe("listing-units-1.0.0", () => {
  it("une los afirmados y deja los candidatos pendientes", () => {
    const units = listingUnits({
      keys: ["a", "b", "c", "d"],
      matches: [match("a", "b", "affirmed"), match("c", "d", "candidate")],
      decisions: [],
    });
    expect(units.unitOf.get("b")).toBe("a");
    expect(units.members.get("a")).toEqual(["a", "b"]);
    expect(units.unitOf.get("d")).toBe("d");
    expect(units.pending.map((p) => [p.a, p.b])).toEqual([["c", "d"]]);
  });

  it("el owner confirma un candidato y descarta un afirmado", () => {
    const units = listingUnits({
      keys: ["a", "b", "c", "d"],
      matches: [match("a", "b", "affirmed"), match("c", "d", "candidate")],
      decisions: [
        {
          a: "a",
          b: "b",
          decision: "dismissed",
          decidedAt: "2026-12-01T00:00:00Z",
        },
        {
          a: "c",
          b: "d",
          decision: "confirmed",
          decidedAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    expect(units.unitOf.get("b")).toBe("b");
    expect(units.unitOf.get("d")).toBe("c");
    expect(units.links).toEqual([
      { a: "c", b: "d", basis: "owner_confirmed", score: 0.5 },
    ]);
    expect(units.pending).toEqual([]);
  });

  it("una confirmación vale aunque la deduplicación no vea el par", () => {
    const units = listingUnits({
      keys: ["a", "b"],
      matches: [],
      decisions: [
        {
          a: "a",
          b: "b",
          decision: "confirmed",
          decidedAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    expect(units.members.get("a")).toEqual(["a", "b"]);
    expect(units.links[0]).toMatchObject({
      basis: "owner_confirmed",
      score: null,
    });
  });

  it("nombra un descarte que un tercero vuelve a unir", () => {
    const units = listingUnits({
      keys: ["a", "b", "c"],
      matches: [match("a", "c", "affirmed"), match("b", "c", "affirmed")],
      decisions: [
        {
          a: "a",
          b: "b",
          decision: "dismissed",
          decidedAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    expect(units.members.get("a")).toEqual(["a", "b", "c"]);
    expect(units.dismissedInside).toEqual([{ a: "a", b: "b" }]);
  });

  it("un candidato dentro de la misma unidad no queda pendiente", () => {
    const units = listingUnits({
      keys: ["a", "b", "c"],
      matches: [
        match("a", "b", "affirmed"),
        match("b", "c", "affirmed"),
        match("a", "c", "candidate"),
      ],
      decisions: [],
    });
    expect(units.pending).toEqual([]);
  });

  it("ignora decisiones sobre avisos que no están", () => {
    const units = listingUnits({
      keys: ["a"],
      matches: [],
      decisions: [
        {
          a: "a",
          b: "z",
          decision: "confirmed",
          decidedAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    expect(units.links).toEqual([]);
  });

  it("ordena pares", () => {
    expect(orderedPair("b", "a")).toEqual({ a: "a", b: "b" });
    expect(pairKey("b", "a")).toBe(pairKey("a", "b"));
  });
});
