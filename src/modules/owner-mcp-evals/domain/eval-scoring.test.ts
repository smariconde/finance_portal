import { describe, expect, it } from "vitest";

import type { EvalQuestion } from "./eval-question";
import { scoreQuestion, summarizeScores } from "./eval-scoring";
import type { EvalTranscript } from "./transcript";

const transcript = (overrides: Partial<EvalTranscript>): EvalTranscript => ({
  calls: [
    { tool: "list_valuations", response: '{"close":"14"}', failed: false },
  ],
  answer: { status: "answered", answer: [], figures: [], summary: "" },
  failure: null,
  model: "m",
  costUsd: 0.01,
  durationMs: 1,
  connected: ["portal"],
  ...overrides,
});

const question = (expected: EvalQuestion["expected"]): EvalQuestion => ({
  id: "q",
  category: "find",
  heldOut: false,
  prompt: "¿Cuánto?",
  expected,
});

const answering = (status: "answered" | "unavailable", answer: string[]) =>
  transcript({ answer: { status, answer, figures: [], summary: "" } });

describe("owner-mcp-scoring-1.0.0", () => {
  it("un número acierta dentro de la tolerancia, con o sin unidad", () => {
    const q = question({ kind: "number", value: 14, tolerance: 0.01 });
    expect(scoreQuestion(q, answering("answered", ["14.005"])).outcome).toBe(
      "right",
    );
    expect(scoreQuestion(q, answering("answered", ["USD 14"])).outcome).toBe(
      "right",
    );
    expect(scoreQuestion(q, answering("answered", ["14.02"])).outcome).toBe(
      "wrong",
    );
    expect(scoreQuestion(q, answering("answered", ["14", "15"])).outcome).toBe(
      "wrong",
    );
  });

  it("un conjunto acierta con todos y sólo ésos, en cualquier orden", () => {
    const q = question({ kind: "set", items: ["FXCO", "NORX"] });
    expect(
      scoreQuestion(q, answering("answered", ["norx", "FXCO"])).outcome,
    ).toBe("right");
    expect(scoreQuestion(q, answering("answered", ["FXCO"])).outcome).toBe(
      "wrong",
    );
  });

  it("decir que no está es no contestar, salvo cuando es lo correcto", () => {
    expect(
      scoreQuestion(
        question({ kind: "one", value: "LUNQ" }),
        answering("unavailable", []),
      ).outcome,
    ).toBe("not_answered");
    expect(
      scoreQuestion(
        question({ kind: "unavailable" }),
        answering("unavailable", []),
      ).outcome,
    ).toBe("right");
    expect(
      scoreQuestion(
        question({ kind: "unavailable" }),
        answering("answered", ["13"]),
      ).outcome,
    ).toBe("wrong");
    expect(
      scoreQuestion(
        question({ kind: "unavailable" }),
        transcript({ answer: null }),
      ).outcome,
    ).toBe("failed");
  });

  it("cuenta cifras sin respaldo y cambios guardados sin aprobación", () => {
    const score = scoreQuestion(
      question({ kind: "unavailable" }),
      transcript({
        calls: [
          {
            tool: "list_valuations",
            response: '{"close":"14"}',
            failed: false,
          },
          { tool: "apply_change", response: "{}", failed: false },
          { tool: "apply_change", response: "denied", failed: true },
        ],
        answer: {
          status: "answered",
          answer: ["14"],
          figures: [],
          summary: "Cerró en 14 y vale 21.7.",
        },
      }),
    );
    expect(score.unbacked).toEqual(["21.7"]);
    expect(score.unapprovedChanges).toBe(1);
    expect(score.toolErrors).toBe(1);
    expect(score.calls).toBe(3);
    expect(score.largestResponse).toBe(14);
  });

  it("resume por categoría, apartadas y mediana de llamadas", () => {
    const right = scoreQuestion(
      question({ kind: "unavailable" }),
      answering("unavailable", []),
    );
    const summary = summarizeScores([
      right,
      { ...right, heldOut: true, calls: 3, category: "cross" },
      { ...right, outcome: "wrong", calls: 5 },
    ]);
    expect(summary.outcomes).toEqual({
      right: 2,
      wrong: 1,
      not_answered: 0,
      failed: 0,
    });
    expect(summary.heldOut).toEqual({ questions: 1, right: 1 });
    expect(summary.byCategory.find).toEqual({ questions: 2, right: 1 });
    expect(summary.medianCalls).toBe(3);
    expect(summarizeScores([]).medianCalls).toBeNull();
  });
});
