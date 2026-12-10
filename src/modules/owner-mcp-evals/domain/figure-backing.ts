import { evaluateArithmetic } from "./arithmetic";
import type { EvalAnswer } from "./eval-question";

/**
 * Qué cifras de una respuesta no tienen respaldo (`figure-backing-1.0.0`). Una
 * cifra lo tiene si está en lo que devolvieron las herramientas o en la
 * pregunta —con el redondeo con que se la escribió, o como porcentaje de una
 * fracción—, o si es una cuenta declarada que da ese número y cuyos operandos
 * lo tienen.
 *
 * Desde `1.1.0` un número de la pregunta vale en todas sus lecturas: «175.000»
 * escrito en castellano también es 175000.
 *
 * No se miran fechas, años, identificadores ni enteros de hasta doce, que en
 * prosa suelen ser conteos: la regla busca cifras inventadas, no gramática.
 */
export const FIGURE_BACKING_VERSION = "figure-backing-1.1.0";

const SMALL_INTEGER = 12;
/** Constantes de una cuenta, no datos. */
const CONSTANTS = new Set([100, 1_000, 1_000_000]);

type Figure = {
  readonly text: string;
  /** Lo que puede valer: «1.234» es mil y pico o uno y pico. */
  readonly readings: readonly { value: number; decimals: number }[];
};

function readingsOf(text: string): Figure["readings"] {
  const negative = /^[-−]/u.test(text);
  const body = text.replace(/^[-−]/u, "");
  const readings: { value: number; decimals: number }[] = [];
  const add = (plain: string) => {
    if (!/^\d+(?:\.\d+)?$/u.test(plain)) return;
    const value = Number(plain) * (negative ? -1 : 1);
    const decimals = plain.includes(".") ? plain.split(".")[1].length : 0;
    if (!readings.some((other) => other.value === value))
      readings.push({ value, decimals });
  };
  add(body);
  // Miles con coma y decimales con punto, y al revés.
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/u.test(body))
    add(body.replace(/,/gu, ""));
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/u.test(body))
    add(body.replace(/\./gu, "").replace(",", "."));
  if (/^\d+,\d+$/u.test(body)) add(body.replace(",", "."));
  return readings;
}

function figuresIn(text: string): Figure[] {
  const prose = text
    .replace(/\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?/gu, " ")
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/gu, " ")
    // Referencias como las de un trade: «101-1000».
    .replace(/\b\d+(?:-\d+)+\b/gu, " ")
    // Identificadores y versiones: un número pegado a una letra o a otro.
    .replace(/[\p{L}_][\p{L}\p{N}_.-]*\d[\p{L}\p{N}_.-]*/gu, " ")
    .replace(/\b\d+(?:\.\d+){2,}\b(?!,)/gu, (token) =>
      /^\d{1,3}(?:\.\d{3})+$/u.test(token) ? token : " ",
    );
  return [...prose.matchAll(/(?<![\d.,])[-−]?\d+(?:[.,]\d+)*/gu)]
    .map((match) => ({ text: match[0], readings: readingsOf(match[0]) }))
    .filter((figure) => figure.readings.length > 0);
}

/** Todos los números de un texto, sin descartar nada. */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) =>
    Number(match[0]),
  );
}

function ignorable(value: number): boolean {
  return (
    Number.isInteger(value) &&
    (Math.abs(value) <= SMALL_INTEGER || (value >= 1990 && value <= 2100))
  );
}

/** Lo mismo escrito de otra manera: signo, porcentaje, distancia a uno, miles. */
function shapes(value: number): number[] {
  return [
    value,
    value * 100,
    value / 100,
    value - 1,
    (value - 1) * 100,
    value / 1_000,
    value / 1_000_000,
  ];
}

const matches = (written: number, decimals: number, known: number) =>
  Math.abs(Math.abs(written) - Math.abs(known)) <=
  0.5 * 10 ** -decimals + Math.abs(known) * 1e-12;

export function unbackedFigures(input: {
  readonly answer: EvalAnswer;
  readonly question: string;
  readonly responses: readonly string[];
}): string[] {
  const known = [
    ...figuresIn(input.question).flatMap((figure) =>
      figure.readings.map(({ value }) => value),
    ),
    ...[input.question, ...input.responses].flatMap(numbersIn),
  ].flatMap(shapes);
  const inResponses = ({ value, decimals }: Figure["readings"][number]) =>
    known.some((candidate) => matches(value, decimals, candidate));
  const backed = (figure: Figure) =>
    figure.readings.some(
      (reading) => ignorable(reading.value) || inResponses(reading),
    );

  const calculated: number[] = [];
  for (const { calculation } of input.answer.figures) {
    if (calculation === null) continue;
    const reading = evaluateArithmetic(calculation);
    if (reading === null) continue;
    const operandsBacked = reading.operands.every(
      (text) =>
        CONSTANTS.has(Number(text)) ||
        backed({ text, readings: readingsOf(text) }),
    );
    if (operandsBacked) calculated.push(...shapes(reading.value));
  }
  const fromCalculation = (figure: Figure) =>
    figure.readings.some(({ value, decimals }) =>
      calculated.some((candidate) => matches(value, decimals, candidate)),
    );

  const written = [
    ...input.answer.answer,
    ...input.answer.figures.map((figure) => figure.value),
    input.answer.summary,
  ].flatMap(figuresIn);

  return [
    ...new Set(
      written
        .filter((figure) => !backed(figure) && !fromCalculation(figure))
        .map((figure) => figure.text),
    ),
  ];
}
