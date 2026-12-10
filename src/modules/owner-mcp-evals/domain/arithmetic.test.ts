import { describe, expect, it } from "vitest";

import { evaluateArithmetic } from "./arithmetic";

describe("evaluateArithmetic", () => {
  it("respeta precedencia, paréntesis, signo y funciones", () => {
    expect(evaluateArithmetic("1 + 2 * 3")?.value).toBe(7);
    expect(evaluateArithmetic("(1 + 2) * 3")?.value).toBe(9);
    expect(evaluateArithmetic("-(120 - 80) / 2")?.value).toBe(-20);
    expect(evaluateArithmetic("sum(120, -80, 60)")?.value).toBe(100);
    expect(evaluateArithmetic("median(3, 1, 2, 10)")?.value).toBe(2.5);
    expect(evaluateArithmetic("mean(1,2) + max(4, 9) - min(4, 9)")?.value).toBe(
      6.5,
    );
    expect(evaluateArithmetic("abs(-3.5)")?.value).toBe(3.5);
  });

  it("devuelve los operandos con su texto", () => {
    expect(evaluateArithmetic("14 / 13.39 - 1")?.operands).toEqual([
      "14",
      "13.39",
      "1",
    ]);
  });

  it("no evalúa lo que no es una cuenta", () => {
    for (const text of [
      "",
      "1 +",
      "2 ** 3",
      "process.exit(1)",
      "sum(1",
      "foo(2)",
      "1 / 0",
      "1,000 + 2",
      "(".repeat(50) + "1" + ")".repeat(50),
    ])
      expect(evaluateArithmetic(text), text).toBeNull();
  });
});
