import { describe, expect, it } from "vitest";

import {
  foldPortfolio,
  isRedundantPortfolioEntry,
  portfolioRequestSchema,
  remodelScopeDecision,
  visitRemodelScope,
  type PortfolioEntry,
  type VisitNote,
} from "./listing-portfolio";

const AT = "2026-12-01T12:00:00.000Z";

function visit(overrides: Partial<VisitNote> = {}): VisitNote {
  return {
    visitedOn: "2026-11-30",
    humidity: null,
    structure: null,
    installations: null,
    orientation: null,
    noise: null,
    chosenScope: null,
    notes: null,
    ...overrides,
  };
}

function visitsOf(...notes: VisitNote[]) {
  return foldPortfolio(
    notes.map((note, index): PortfolioEntry => ({
      sequence: index + 1,
      recordedAt: AT,
      kind: "visit",
      ...note,
    })),
  ).visits;
}

describe("listing-portfolio-1.0.0", () => {
  it("sin entradas el aviso no está en la cartera", () => {
    const state = foldPortfolio([]);
    expect(state.stage).toBeNull();
    expect(state.stageBasis).toBeNull();
  });

  it("vale la última etapa elegida", () => {
    const state = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "stage", stage: "following" },
      {
        sequence: 2,
        recordedAt: "2026-12-02T00:00:00.000Z",
        kind: "stage",
        stage: "negotiating",
      },
    ]);
    expect(state.stage).toBe("negotiating");
    expect(state.stageBasis).toBe("chosen");
    expect(state.stageSince).toBe("2026-12-02T00:00:00.000Z");
  });

  it("una visita sin etapa elegida se lee como visitado", () => {
    const state = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "visit", ...visit() },
    ]);
    expect(state.stage).toBe("visited");
    expect(state.stageBasis).toBe("visit");
  });

  it("ordena las visitas de la más reciente a la más vieja", () => {
    const visits = visitsOf(
      visit({ visitedOn: "2026-11-30", notes: "a" }),
      visit({ visitedOn: "2026-11-28", notes: "b" }),
      visit({ visitedOn: "2026-11-30", notes: "c" }),
    );
    expect(visits.map((v) => v.notes)).toEqual(["c", "a", "b"]);
  });

  it("la misma etapa elegida otra vez no cambia nada", () => {
    const state = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "stage", stage: "following" },
    ]);
    expect(
      isRedundantPortfolioEntry(state, { kind: "stage", stage: "following" }),
    ).toBe(true);
    expect(
      isRedundantPortfolioEntry(state, { kind: "stage", stage: "discarded" }),
    ).toBe(false);
    // Elegir «visitado» cuando sólo se leía de una visita sí se anota.
    const read = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "visit", ...visit() },
    ]);
    expect(
      isRedundantPortfolioEntry(read, { kind: "stage", stage: "visited" }),
    ).toBe(false);
  });
});

describe("listing-portfolio-1.1.0: motivo del descarte", () => {
  it("el descarte vigente expone su motivo; otra etapa lo borra", () => {
    const discarded = foldPortfolio([
      {
        sequence: 1,
        recordedAt: AT,
        kind: "stage",
        stage: "discarded",
        discardReason: "location",
      },
    ]);
    expect(discarded.discardReason).toBe("location");
    // Cambiar de motivo es una entrada; repetirlo no.
    expect(
      isRedundantPortfolioEntry(discarded, {
        kind: "stage",
        stage: "discarded",
        discardReason: "location",
      }),
    ).toBe(true);
    expect(
      isRedundantPortfolioEntry(discarded, {
        kind: "stage",
        stage: "discarded",
        discardReason: "price",
      }),
    ).toBe(false);
    const followed = foldPortfolio([
      {
        sequence: 1,
        recordedAt: AT,
        kind: "stage",
        stage: "discarded",
        discardReason: "location",
      },
      { sequence: 2, recordedAt: AT, kind: "stage", stage: "following" },
    ]);
    expect(followed.discardReason).toBeNull();
  });

  it("el esquema acepta un motivo sólo al descartar, y sin motivo es null", () => {
    expect(
      portfolioRequestSchema.parse({
        kind: "stage",
        listing: "remax-ar.a",
        stage: "discarded",
      }),
    ).toMatchObject({ discardReason: null });
    expect(
      portfolioRequestSchema.safeParse({
        kind: "stage",
        listing: "remax-ar.a",
        stage: "following",
        discardReason: "price",
      }).success,
    ).toBe(false);
    expect(
      portfolioRequestSchema.safeParse({
        kind: "stage",
        listing: "remax-ar.a",
        stage: "discarded",
        discardReason: "boring",
      }).success,
    ).toBe(false);
  });
});

describe("portfolioRequestSchema", () => {
  const base = {
    kind: "visit",
    listing: "remax-ar.abc",
    visitedOn: "2026-11-30",
    humidity: "minor",
    structure: null,
    installations: null,
    orientation: "NE",
    noise: null,
    chosenScope: null,
    notes: "  Techo   con mancha\nen el baño  ",
  };

  it("acepta una visita y normaliza las notas", () => {
    const parsed = portfolioRequestSchema.parse(base);
    if (parsed.kind !== "visit") throw new Error("kind");
    expect(parsed.notes).toBe("Techo con mancha\nen el baño");
  });

  it("notas vacías son «sin notas»", () => {
    const parsed = portfolioRequestSchema.parse({ ...base, notes: "   " });
    if (parsed.kind !== "visit") throw new Error("kind");
    expect(parsed.notes).toBeNull();
  });

  it("rechaza un campo de más, un valor fuera del conjunto y una fecha inválida", () => {
    expect(
      portfolioRequestSchema.safeParse({ ...base, url: "x" }).success,
    ).toBe(false);
    expect(
      portfolioRequestSchema.safeParse({ ...base, humidity: "wet" }).success,
    ).toBe(false);
    expect(
      portfolioRequestSchema.safeParse({ ...base, visitedOn: "2026-02-30" })
        .success,
    ).toBe(false);
    expect(
      portfolioRequestSchema.safeParse({ ...base, notes: "a\u0000b" }).success,
    ).toBe(false);
    expect(
      portfolioRequestSchema.safeParse({ ...base, notes: "x".repeat(501) })
        .success,
    ).toBe(false);
  });

  it("acepta una etapa y rechaza una desconocida", () => {
    expect(
      portfolioRequestSchema.safeParse({
        kind: "stage",
        listing: "remax-ar.abc",
        stage: "following",
      }).success,
    ).toBe(true);
    expect(
      portfolioRequestSchema.safeParse({
        kind: "stage",
        listing: "remax-ar.abc",
        stage: "sold",
      }).success,
    ).toBe(false);
  });
});

describe("visit-remodel-scope-1.1.0", () => {
  it("sin visitas no sugiere nada", () => {
    expect(visitRemodelScope([], "good")).toBeNull();
  });

  it("estructura comprometida o humedad grave piden obra a fondo", () => {
    expect(
      visitRemodelScope(visitsOf(visit({ structure: "compromised" })), "good"),
    ).toMatchObject({
      scope: "full",
      basis: "visit_rule",
      reasons: ["structure_compromised"],
    });
    expect(
      visitRemodelScope(visitsOf(visit({ humidity: "severe" })), "unknown"),
    ).toMatchObject({ scope: "full", reasons: ["humidity_severe"] });
  });

  it("fisuras, humedad leve o instalaciones viejas piden reciclaje", () => {
    const result = visitRemodelScope(
      visitsOf(
        visit({
          humidity: "minor",
          structure: "minor_cracks",
          installations: "dated",
        }),
      ),
      "good",
    );
    expect(result).toMatchObject({
      scope: "systems",
      reasons: [
        "structure_minor_cracks",
        "humidity_minor",
        "installations_dated",
      ],
    });
  });

  it("los tres rubros sanos bajan a terminaciones aunque el aviso diga «a reciclar»", () => {
    expect(
      visitRemodelScope(
        visitsOf(
          visit({
            humidity: "none",
            structure: "sound",
            installations: "current",
          }),
        ),
        "to_renovate",
      ),
    ).toMatchObject({
      scope: "finishes",
      basis: "visit_rule",
      reasons: ["all_sound"],
    });
  });

  it("sin ver los tres rubros la visita no baja el alcance publicado", () => {
    // Sólo vio la humedad, sana: no prueba nada de las instalaciones.
    expect(
      visitRemodelScope(visitsOf(visit({ humidity: "none" })), "to_renovate"),
    ).toBeNull();
    // Reciclaje sobre un aviso «a reciclar» no cambia nada.
    expect(
      visitRemodelScope(
        visitsOf(visit({ installations: "dated" })),
        "to_renovate",
      ),
    ).toBeNull();
    // Pero sí sube un aviso «bueno».
    expect(
      visitRemodelScope(visitsOf(visit({ installations: "dated" })), "good"),
    ).toMatchObject({ scope: "systems" });
  });

  it("orientación y ruido no mueven la obra", () => {
    expect(
      visitRemodelScope(
        visitsOf(visit({ orientation: "S", noise: "high" })),
        "good",
      ),
    ).toBeNull();
  });

  it("el alcance elegido por el owner pisa la regla", () => {
    expect(
      visitRemodelScope(
        visitsOf(visit({ structure: "compromised", chosenScope: "systems" })),
        "good",
      ),
    ).toMatchObject({ scope: "systems", basis: "owner", reasons: [] });
  });

  it("decide la visita más reciente", () => {
    expect(
      visitRemodelScope(
        visitsOf(
          visit({ visitedOn: "2026-11-20", structure: "compromised" }),
          visit({
            visitedOn: "2026-11-29",
            humidity: "none",
            structure: "sound",
            installations: "current",
          }),
        ),
        "good",
      ),
    ).toMatchObject({ scope: "finishes", visitedOn: "2026-11-29" });
  });
});

describe("owner-remodel-scope-1.0.0: la obra elegida sin visita", () => {
  const LATER = "2026-12-02T12:00:00.000Z";
  const BEFORE = "2026-11-30T12:00:00.000Z";
  const choice = (
    scope: "finishes" | "systems" | "full" | null,
    at = LATER,
  ) => ({
    scope,
    recordedAt: at,
  });

  it("una elección sola no pone el aviso en la cartera ni es una visita", () => {
    const state = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "scope", chosenScope: "full" },
      { sequence: 2, recordedAt: LATER, kind: "scope", chosenScope: "systems" },
    ]);
    expect(state.stage).toBeNull();
    expect(state.visits).toEqual([]);
    expect(state.scopeChoice).toEqual(choice("systems"));
  });

  it("nunca es redundante: la vigente puede estar en otro aviso de la casa", () => {
    const state = foldPortfolio([
      { sequence: 1, recordedAt: AT, kind: "scope", chosenScope: "full" },
    ]);
    expect(
      isRedundantPortfolioEntry(state, { kind: "scope", chosenScope: "full" }),
    ).toBe(false);
  });

  it("sin elección decide la visita, y sin visita el estado publicado", () => {
    expect(remodelScopeDecision([], null, "unknown")).toBeNull();
    expect(
      remodelScopeDecision(
        visitsOf(visit({ structure: "compromised" })),
        null,
        "good",
      ),
    ).toMatchObject({ scope: "full", basis: "visit_rule" });
  });

  it("la elección pisa la regla de la visita, aunque la visita sea posterior", () => {
    for (const at of [BEFORE, LATER])
      expect(
        remodelScopeDecision(
          visitsOf(visit({ structure: "compromised" })),
          choice("finishes", at),
          "good",
        ),
      ).toEqual({
        version: "owner-remodel-scope-1.0.0",
        scope: "finishes",
        basis: "owner",
        chosenAt: at,
      });
  });

  it("entre dos obras elegidas vale la última", () => {
    const visits = visitsOf(visit({ chosenScope: "systems" }));
    expect(
      remodelScopeDecision(visits, choice("full", BEFORE), "good"),
    ).toMatchObject({ scope: "systems", visitedOn: "2026-11-30" });
    expect(
      remodelScopeDecision(visits, choice("full", LATER), "good"),
    ).toMatchObject({ scope: "full", chosenAt: LATER });
  });

  it("volver a la automática olvida la obra elegida y deja lo que la visita vio", () => {
    expect(
      remodelScopeDecision(
        visitsOf(visit({ structure: "compromised", chosenScope: "finishes" })),
        choice(null),
        "good",
      ),
    ).toMatchObject({ scope: "full", basis: "visit_rule" });
    expect(remodelScopeDecision([], choice(null), "good")).toBeNull();
  });

  it("el esquema pide la obra o null, y nada más", () => {
    const base = { kind: "scope", listing: "remax-ar.a" };
    const ok = (extra: object) =>
      portfolioRequestSchema.safeParse({ ...base, ...extra }).success;
    expect(ok({ chosenScope: "full" })).toBe(true);
    expect(ok({ chosenScope: null })).toBe(true);
    expect(ok({})).toBe(false);
    expect(ok({ chosenScope: "demolish" })).toBe(false);
    expect(ok({ chosenScope: "full", notes: "x" })).toBe(false);
  });
});
