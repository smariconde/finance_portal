import { describe, expect, it } from "vitest";

import {
  foldNegotiation,
  isRedundantEntry,
  negotiationRequestSchema,
  type NegotiationEntry,
} from "./negotiation-log";

const FROZEN = {
  dealCase: "flip" as const,
  version: "deal-flip-1.0.0",
  inputHash: "c".repeat(64),
  maxPurchaseUsd: 90_000,
  askingUsd: 120_000,
};

const at = "2026-12-01T12:00:00.000Z";

describe("negotiation-log-1.0.0", () => {
  it("lee el estado, el último caso y las ofertas por fecha", () => {
    const entries: NegotiationEntry[] = [
      { sequence: 1, recordedAt: at, kind: "case", frozen: FROZEN },
      {
        sequence: 2,
        recordedAt: at,
        kind: "offer",
        party: "owner",
        amount: "100000",
        currency: "USD",
        occurredOn: "2026-11-28",
        conditions: null,
      },
      {
        sequence: 3,
        recordedAt: at,
        kind: "offer",
        party: "seller",
        amount: "112000",
        currency: "USD",
        occurredOn: "2026-11-27",
        conditions: "escritura en 60 días",
      },
      {
        sequence: 4,
        recordedAt: at,
        kind: "outcome",
        outcome: "rejected",
        occurredOn: "2026-11-30",
      },
    ];
    const state = foldNegotiation([...entries].reverse());
    expect(state.status).toBe("rejected");
    expect(state.chosenCase).toEqual(FROZEN);
    expect(state.offers.map((offer) => offer.sequence)).toEqual([3, 2]);
    expect(state.entries).toBe(4);
  });

  it("sin entradas está abierta y sin caso", () => {
    expect(foldNegotiation([])).toMatchObject({
      status: "open",
      chosenCase: null,
      offers: [],
    });
  });

  it("no anota lo que no cambia nada", () => {
    const state = foldNegotiation([
      { sequence: 1, recordedAt: at, kind: "case", frozen: FROZEN },
    ]);
    expect(isRedundantEntry(state, { kind: "case", frozen: FROZEN })).toBe(
      true,
    );
    expect(
      isRedundantEntry(state, {
        kind: "case",
        frozen: { ...FROZEN, inputHash: "d".repeat(64) },
      }),
    ).toBe(false);
    expect(
      isRedundantEntry(state, {
        kind: "outcome",
        outcome: "open",
        occurredOn: "2026-12-01",
      }),
    ).toBe(true);
  });

  it("acepta una oferta cerrada y limpia las condiciones", () => {
    const parsed = negotiationRequestSchema.parse({
      kind: "offer",
      listing: "remax-ar.abc",
      party: "owner",
      amount: "98500.50",
      currency: "USD",
      occurredOn: "2026-11-30",
      conditions: "  contado,\n  posesión inmediata ",
    });
    expect(parsed).toMatchObject({ conditions: "contado, posesión inmediata" });
  });

  it.each([
    ["un campo de más", { extra: 1 }],
    ["un monto en cero", { amount: "0" }],
    ["un monto negativo", { amount: "-5" }],
    ["un monto con tres decimales", { amount: "1.005" }],
    ["un monto con exponente", { amount: "1e5" }],
    ["una fecha imposible", { occurredOn: "2026-02-30" }],
    ["otra moneda", { currency: "EUR" }],
    ["otra parte", { party: "agent" }],
    ["condiciones largas", { conditions: "x".repeat(281) }],
    ["un control en las condiciones", { conditions: "a\u0007b" }],
  ])("rechaza %s", (_label, overrides) => {
    const result = negotiationRequestSchema.safeParse({
      kind: "offer",
      listing: "remax-ar.abc",
      party: "owner",
      amount: "100000",
      currency: "USD",
      occurredOn: "2026-11-30",
      conditions: "",
      ...overrides,
    });
    expect(result.success).toBe(false);
  });

  it("el caso viaja sólo como código: nunca la cifra", () => {
    expect(
      negotiationRequestSchema.safeParse({
        kind: "case",
        listing: "remax-ar.abc",
        dealCase: "flip",
        maxPurchaseUsd: 1,
      }).success,
    ).toBe(false);
    expect(
      negotiationRequestSchema.safeParse({
        kind: "case",
        listing: "remax-ar.abc",
        dealCase: "subdivide",
      }).success,
    ).toBe(false);
  });
});
