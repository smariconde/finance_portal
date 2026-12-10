/**
 * Una cuenta escrita por el asistente, evaluada por el código: así una cifra
 * calculada se puede verificar en lugar de creerle. Sólo números, `+ - * / ( )`
 * y seis funciones; nunca `eval`.
 */
export type ArithmeticReading = {
  readonly value: number;
  /** Los números que la cuenta usa, en orden y con su texto. */
  readonly operands: readonly string[];
};

const FUNCTIONS: Readonly<Record<string, (values: number[]) => number>> = {
  sum: (values) => values.reduce((a, b) => a + b, 0),
  mean: (values) => values.reduce((a, b) => a + b, 0) / values.length,
  median: (values) => {
    const sorted = values.toSorted((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 === 1
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  },
  min: (values) => Math.min(...values),
  max: (values) => Math.max(...values),
  abs: ([value]) => Math.abs(value),
};

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([a-z]+)|([-+*/(),]))/uy;
const MAX_DEPTH = 40;

function tokensOf(text: string): string[] | null {
  const tokens: string[] = [];
  const end = text.trimEnd().length;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < end) {
    const match = TOKEN.exec(text);
    if (match === null) return null;
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

/** `null` si no es una cuenta o no da un número finito. */
export function evaluateArithmetic(text: string): ArithmeticReading | null {
  const tokens = tokensOf(text);
  if (tokens === null || tokens.length === 0) return null;
  const operands: string[] = [];
  let at = 0;
  let depth = 0;
  const fail = (): never => {
    throw new SyntaxError("not arithmetic");
  };
  const expect = (token: string) => {
    if (tokens[at] !== token) fail();
    at += 1;
  };

  function factor(): number {
    depth += 1;
    if (depth > MAX_DEPTH) fail();
    try {
      const token = tokens![at];
      at += 1;
      if (token === undefined) return fail();
      if (token === "-") return -factor();
      if (token === "(") {
        const value = expression();
        expect(")");
        return value;
      }
      if (/^\d/u.test(token)) {
        operands.push(token);
        return Number(token);
      }
      if (!Object.hasOwn(FUNCTIONS, token)) return fail();
      expect("(");
      const values = [expression()];
      while (tokens![at] === ",") {
        at += 1;
        values.push(expression());
      }
      expect(")");
      return FUNCTIONS[token](values);
    } finally {
      depth -= 1;
    }
  }
  function term(): number {
    let value = factor();
    while (tokens![at] === "*" || tokens![at] === "/") {
      const operator = tokens![at];
      at += 1;
      const right = factor();
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  }
  function expression(): number {
    let value = term();
    while (tokens![at] === "+" || tokens![at] === "-") {
      const operator = tokens![at];
      at += 1;
      const right = term();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  try {
    const value = expression();
    return at === tokens.length && Number.isFinite(value)
      ? { value, operands }
      : null;
  } catch {
    return null;
  }
}
