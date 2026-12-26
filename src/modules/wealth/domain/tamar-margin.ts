import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import { days360 } from "./bond-schedule";
import { print, type BondYieldResult } from "./bond-yield";
import type { IndexBook } from "./index-book";

/**
 * Cuánto paga por encima de la TAMAR lo que ajusta por ella (`tamar-margin-1.0.0`,
 * `F16-04`). El pago final capitaliza por mes, en meses 30/360, el promedio de la
 * TAMAR más el margen de la emisión:
 *
 *   100 × (1 + TEM) ^ (días ÷ 30)
 *   TEM = (1 + (TAMAR + margen) × 32 ÷ 365) ^ (365 ÷ 32 ÷ 12) − 1
 *
 * Una TIR en pesos supondría qué va a hacer la tasa. Acá se la deja donde está y se
 * resta la TAMAR misma, así que el resultado casi no depende de esa suposición: es
 * el margen, en puntos de tasa efectiva anual, que deja el precio de hoy.
 */
export const TAMAR_MARGIN_VERSION = "tamar-margin-1.0.0";

const TERM_DAYS = 32;
const monthly = (annual: number) =>
  (1 + (annual / 100) * (TERM_DAYS / 365)) ** (365 / TERM_DAYS / 12) - 1;

const grown = (issuedOn: string, to: string, rate: number) =>
  100 * (1 + monthly(rate)) ** (days360(issuedOn, to) / 30);

/** Lo que pagaría al vencer, por cada 100, si la TAMAR se queda donde está. */
export function tamarPayout(input: {
  readonly issuedOn: string;
  readonly settlesOn: string;
  readonly maturesOn: string;
  readonly margin: number;
  readonly book: IndexBook;
}): number | null {
  const { issuedOn, settlesOn, maturesOn, margin, book } = input;
  const tamar = book.tamarFor(issuedOn, settlesOn, maturesOn);
  return tamar === null
    ? null
    : grown(issuedOn, maturesOn, tamar.wholeLife + margin);
}

export type TamarReading = {
  readonly result: BondYieldResult;
  /** TIR en pesos si la TAMAR no cambia, en porcentaje. */
  readonly pesoYield: string | null;
};

export function tamarMargin(input: {
  readonly issuedOn: string;
  readonly settlesOn: string;
  readonly maturesOn: string;
  /** Margen de la emisión, en puntos de TNA. */
  readonly margin: number;
  readonly price: number;
  readonly feePercent: number;
  readonly book: IndexBook;
}): TamarReading | null {
  const { issuedOn, settlesOn, maturesOn, margin, price } = input;
  const tamar = input.book.tamarFor(issuedOn, settlesOn, maturesOn);
  if (tamar === null) return null;
  if (!(price > 0)) {
    return {
      result: { ok: false, gap: "price_not_positive" },
      pesoYield: null,
    };
  }
  const final = grown(issuedOn, maturesOn, tamar.wholeLife + margin);
  const technicalValue = grown(issuedOn, settlesOn, tamar.soFar + margin);
  const years = calendarDaysBetween(settlesOn, maturesOn) / 365;
  const yieldAt = (paid: number) => (final / paid) ** (1 / years) - 1;
  const over = (rate: number) =>
    (1 + rate) / (1 + monthly(tamar.latest)) ** 12 - 1;
  const rate = yieldAt(price);
  const accrued = technicalValue - 100;
  return {
    pesoYield: print(rate * 100),
    result: {
      ok: true,
      value: {
        tir: print(over(rate) * 100),
        tirAfterFee: print(
          over(yieldAt(price * (1 + input.feePercent / 100))) * 100,
        ),
        macaulay: print(years),
        modified: print(years / (1 + rate)),
        accrued: print(accrued),
        cleanPrice: print(price - accrued),
        technicalValue: print(technicalValue),
        parity: print((price / technicalValue) * 100),
      },
    },
  };
}
