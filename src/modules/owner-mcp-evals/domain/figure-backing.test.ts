import { describe, expect, it } from "vitest";

import type { EvalAnswer } from "./eval-question";
import { unbackedFigures } from "./figure-backing";

const answer = (overrides: Partial<EvalAnswer>): EvalAnswer => ({
  status: "answered",
  answer: [],
  figures: [],
  summary: "",
  ...overrides,
});

const RESPONSE = JSON.stringify({
  valuePerShare: "13.38595823089633",
  priceToValue: "1.045872081662886",
  close: "14",
  realizedPnl: "154000",
});

const unbacked = (value: Partial<EvalAnswer>, question = "") =>
  unbackedFigures({
    answer: answer(value),
    question,
    responses: [RESPONSE],
  });

describe("figure-backing-1.1.0", () => {
  it("un número de la pregunta escrito con punto de miles respalda el mismo sin punto", () => {
    const summary = { answer: ["SYN-H008"], summary: "Piden menos de 175000." };
    expect(unbacked(summary, "¿Piden menos de 175.000 dólares?")).toEqual([]);
    expect(unbacked(summary, "¿Piden menos de 176.000 dólares?")).toEqual([
      "175000",
    ]);
  });

  it("una cifra redondeada, en porcentaje o como distancia a uno tiene respaldo", () => {
    expect(
      unbacked({
        answer: ["13.39"],
        summary:
          "Vale 13.4 por acción, cotiza a 14, P/V 1.05: 4.6 % arriba, 104.59 %.",
      }),
    ).toEqual([]);
  });

  it("los miles se leen con punto o con coma", () => {
    expect(unbacked({ summary: "Pide 154.000 o 154,000 dólares." })).toEqual(
      [],
    );
  });

  it("una cifra que no salió de ningún lado no tiene respaldo", () => {
    expect(unbacked({ answer: ["13.5"], summary: "Valdría 17.2." })).toEqual([
      "13.5",
      "17.2",
    ]);
  });

  it("no mira fechas, años, identificadores ni conteos chicos", () => {
    expect(
      unbacked({
        summary:
          "El 2026-11-04 (o 4/11/2026), en 2025, el trade 101-1000 de SYN-H035, versión 1.2.0: 3 trades.",
      }),
    ).toEqual([]);
  });

  it("lo que dice la pregunta tiene respaldo", () => {
    expect(unbacked({ summary: "Con 11 % de tasa." }, "tasa de 11 %")).toEqual(
      [],
    );
    expect(unbacked({ summary: "Con 37 % de tasa." })).toEqual(["37"]);
  });

  it("una cuenta declarada respalda su resultado si sus operandos lo tienen", () => {
    const question = "Con 20 CEDEAR por acción.";
    expect(
      unbacked(
        {
          answer: ["0.7"],
          figures: [{ value: "0.7", calculation: "14 / 20" }],
        },
        question,
      ),
    ).toEqual([]);
    expect(
      unbacked(
        {
          answer: ["0.7"],
          figures: [{ value: "0.7", calculation: "14 / 21" }],
        },
        question,
      ),
    ).toEqual(["0.7"]);
    expect(
      unbacked({
        answer: ["3.5"],
        figures: [{ value: "3.5", calculation: "14 / 4.0001 * 1" }],
      }),
    ).toEqual(["3.5"]);
  });
});
