import { describe, expect, it } from "vitest";

import type { PortfolioEntry } from "./listing-portfolio";
import {
  MAX_DIRECTED_VISITS,
  sweepDirectives,
  type DirectiveListing,
} from "./sweep-directives";
import { sweepDirectivesSchema } from "./sweep-directives-contract";

const url = (key: string) => `https://www.remax.com.ar/listings/${key}`;
const listing = (
  key: string,
  overrides: Partial<DirectiveListing["latest"]> = {},
): [string, DirectiveListing] => [
  key,
  {
    source: "remax-ar",
    canonicalUrl: url(key),
    latest: { status: "active", detailSeen: false, ...overrides },
  },
];
const stage = (
  sequence: number,
  value: "following" | "visited" | "negotiating" | "purchased" | "discarded",
): PortfolioEntry => ({
  sequence,
  recordedAt: "2026-11-30T12:00:00.000Z",
  kind: "stage",
  stage: value,
});

describe("listing-sweep-directives-1.0.0", () => {
  it("la cartera primero, por lo que está en juego; después los candidatos sin ficha en el orden del ranking", () => {
    const directives = sweepDirectives({
      source: "remax-ar",
      listings: new Map([
        listing("seguida", { detailSeen: true }),
        listing("negociando", { detailSeen: true }),
        listing("descartada"),
        listing("dada-de-baja", { status: "removed" }),
        listing("top-sin-ficha"),
        listing("top-con-ficha", { detailSeen: true }),
        listing("segunda-sin-ficha"),
      ]),
      portfolio: new Map([
        ["seguida", [stage(1, "following")]],
        ["negociando", [stage(1, "following"), stage(2, "negotiating")]],
        ["descartada", [stage(1, "discarded")]],
        ["dada-de-baja", [stage(1, "following")]],
      ]),
      rankedUnits: [
        ["top-sin-ficha", "top-con-ficha"],
        ["seguida"],
        ["segunda-sin-ficha"],
      ],
    });
    expect(sweepDirectivesSchema.parse(directives)).toEqual(directives);
    expect(directives.visits).toEqual([
      { url: url("negociando"), reason: "portfolio" },
      { url: url("seguida"), reason: "portfolio" },
      { url: url("top-sin-ficha"), reason: "candidate_without_detail" },
      { url: url("segunda-sin-ficha"), reason: "candidate_without_detail" },
    ]);
  });

  it("lo que «Hoy» manda a verificar va después de la cartera y antes del ranking", () => {
    const directives = sweepDirectives({
      source: "remax-ar",
      listings: new Map([
        listing("seguida", { detailSeen: true }),
        listing("tesis-sin-ficha"),
        listing("tesis-con-ficha", { detailSeen: true }),
        listing("top-sin-ficha"),
      ]),
      portfolio: new Map([["seguida", [stage(1, "following")]]]),
      verify: ["tesis-sin-ficha", "tesis-con-ficha", "top-sin-ficha"],
      rankedUnits: [["top-sin-ficha"]],
    });
    expect(directives.visits.map((visit) => visit.url)).toEqual([
      url("seguida"),
      url("tesis-sin-ficha"),
      url("top-sin-ficha"),
    ]);
    // El motivo es uno que la extensión cargada ya conoce.
    expect(directives.visits[1].reason).toBe("candidate_without_detail");
  });

  it("nunca más que el tope ni avisos de otro portal", () => {
    const keys = Array.from({ length: 30 }, (_, i) => `aviso-${i}`);
    const directives = sweepDirectives({
      source: "remax-ar",
      listings: new Map([
        ...keys.map((key) => listing(key)),
        [
          "zp",
          {
            source: "zonaprop",
            canonicalUrl: "https://www.zonaprop.com.ar/x",
            latest: { status: "active", detailSeen: false },
          },
        ],
      ]),
      portfolio: new Map(),
      rankedUnits: [["zp"], ...keys.map((key) => [key])],
    });
    expect(directives.visits).toHaveLength(MAX_DIRECTED_VISITS);
    expect(directives.visits[0].url).toBe(url("aviso-0"));
  });
});
