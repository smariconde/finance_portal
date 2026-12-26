import { bondSchedule, type BondScheduleGap } from "./bond-schedule";
import { settlesOnFrom } from "./byma-settlement";
import { dualFamilyOf, familyOf } from "./fixed-income-catalog";
import type { IndexBook } from "./index-book";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import { tamarPayout } from "./tamar-margin";

/**
 * Qué paga una emisión y cuándo, por cada 100 nominales (`bond-payments-1.0.0`,
 * `F16-07`).
 *
 * `contractual` es un importe que ya está escrito en la emisión. `estimated` depende
 * de un índice que todavía no se publicó: usa el último que hay y no supone que
 * suba. Sin el índice queda la fecha, que sí se conoce, y el importe nulo.
 */
export const BOND_PAYMENTS_VERSION = "bond-payments-1.0.0";

export type PaymentCertainty = "contractual" | "estimated";
export type BondPayment = {
  readonly on: string;
  /** `null` si falta el índice con el que ajusta. */
  readonly interest: number | null;
  readonly amortization: number | null;
};
export type BondPaymentsGap =
  | BondScheduleGap
  /** IOL no publica su ficha, o todavía no se pidió. */
  | "no_sheet"
  /** Tasa variable sin índice guardado, ON en pesos o monedas que se contradicen. */
  | "unsupported";
export type BondPayments =
  | {
      readonly ok: true;
      readonly currency: "USD" | "ARS";
      readonly certainty: PaymentCertainty;
      readonly payments: readonly BondPayment[];
    }
  | { readonly ok: false; readonly gap: BondPaymentsGap };

export function bondPayments(input: {
  readonly sheet: IolInstrumentSheet;
  /** Los pagos posteriores a este día; puede ser pasado. */
  readonly after: string;
  readonly today: string;
  readonly book: IndexBook | null;
}): BondPayments {
  const { sheet, after, today, book } = input;
  const family = familyOf(sheet);
  if (family === null) return { ok: false, gap: "unsupported" };
  const { issueDate, maturityDate } = sheet;
  if (family === "tamar") {
    if (issueDate === null || maturityDate === null) {
      return { ok: false, gap: "schedule_incomplete" };
    }
    if (maturityDate <= after) return { ok: false, gap: "schedule_ended" };
    const payout =
      book === null
        ? null
        : tamarPayout({
            issuedOn: issueDate,
            settlesOn: today < maturityDate ? today : maturityDate,
            maturesOn: maturityDate,
            margin: Number(sheet.billRate ?? sheet.couponRate ?? 0) * 100,
            book,
          });
    return {
      ok: true,
      currency: "ARS",
      certainty: "estimated",
      payments: [
        {
          on: maturityDate,
          interest: payout === null ? null : payout - 100,
          amortization: payout === null ? null : 100,
        },
      ],
    };
  }

  const adjusts = family === "cer" || family === "usd_linked";
  const schedule = bondSchedule(
    dualFamilyOf(sheet) === null ? sheet : { ...sheet, payments: [] },
    after,
    { unadjusted: adjusts },
  );
  if (!schedule.ok) return { ok: false, gap: schedule.gap };
  /** El índice de esa fecha si ya se publicó; si no, el de hoy. */
  const scaleOn = (on: string): number | null => {
    if (!adjusts) return 1;
    if (book === null) return null;
    const read = (date: string) =>
      family === "cer"
        ? book.cerRatio(issueDate!, date)
        : book.wholesaleFor(date);
    return read(on) ?? (on > today ? read(settlesOnFrom(today)) : null);
  };
  return {
    ok: true,
    currency: family === "notes_usd" || family === "bonds_usd" ? "USD" : "ARS",
    certainty: adjusts ? "estimated" : "contractual",
    payments: schedule.flows.map(({ on, interest, amortization }) => {
      const scale = scaleOn(on);
      return {
        on,
        interest: scale === null ? null : interest * scale,
        amortization: scale === null ? null : amortization * scale,
      };
    }),
  };
}
