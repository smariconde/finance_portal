import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import type { IolInstrumentSheet } from "./iol-instrument-sheet";

/**
 * De la ficha de IOL a los pagos que faltan (`bond-schedule-1.2.0`, `F16-04`),
 * por cada 100 de valor nominal original. Una ficha que se contradice no tiene
 * flujos: sale con su motivo y no se completa a mano.
 *
 * Medido el 2026-12-23 sobre 209 fichas de ON. El cupón de un período es
 * residual × tasa anual ÷ pagos por año, aunque la convención sea ACT/365: ésa
 * sólo decide los intereses corridos.
 *
 * Once de esas fichas traen en el calendario la tasa **del período** (3,125) y en
 * el encabezado la anual (6,25). IOL la vuelve a dividir y publica una TIR
 * demasiado baja. Si el encabezado es exactamente esa cuenta, manda él y queda
 * marcado; cualquier otra diferencia es una contradicción.
 *
 * Una letra o un bono capitalizable del Tesoro no trae calendario: paga todo al
 * final, `100 × (1 + tasa mensual) ^ (días 30/360 ÷ 30)` desde la emisión. La ficha
 * de la letra trae esa tasa; la del bono, doce veces ella. Medido sobre once
 * emisiones: la TIR sale igual a la de IOL, a 0,001 puntos.
 *
 * A algunas fichas les faltan pagos de interés en el medio (del 1 al 18), y sin
 * ellos la TIR sale casi cero. Se completan sólo si el número de pago y las fechas
 * dicen lo mismo, con el mismo cupón a los dos lados; un período más largo que el
 * de la ficha y sin esa prueba es `payments_missing`. IOL no lo mira.
 *
 * De lo que ajusta por CER o por dólar se pueden pedir los pagos **sin** el ajuste
 * (`unadjusted`): quien llama pone el índice.
 */
export const BOND_SCHEDULE_VERSION = "bond-schedule-1.2.0";

/** El encabezado viene redondeado a un decimal: 8,75 figura como 8,8. */
const COUPON_ROUNDING = 0.0501;
const MATURITY_TOLERANCE_DAYS = 7;
const AMORTIZATION_TOLERANCE = 0.5;
/** Cuánto más largo que lo normal puede ser un período sin que falte un pago. */
const PERIOD_TOLERANCE = 1.3;
const DAYS_PER_MONTH = 365.25 / 12;

export type BondScheduleGap =
  | "no_schedule"
  /** CER, dólar linked o tasa variable: el pago depende de un índice. */
  | "indexed"
  | "schedule_incomplete"
  | "frequency_unknown"
  | "repeated_payment_date"
  /** Hasta el próximo pago hay más de un período y nada dice qué falta. */
  | "payments_missing"
  | "schedule_ended"
  | "schedule_misses_maturity"
  | "amortization_not_100"
  | "coupon_contradicts";

export type BondCashflow = {
  readonly on: string;
  readonly interest: number;
  readonly amortization: number;
};

export type BondSchedule =
  | {
      readonly ok: true;
      readonly flows: readonly BondCashflow[];
      /** Capital que falta devolver, por cada 100 originales. */
      readonly outstanding: number;
      /** Tasa anual del período en curso, en porcentaje. */
      readonly currentCoupon: number;
      readonly accruesFrom: string;
      readonly dayCount: "30/360" | "ACT/365";
      readonly couponBasis: "schedule" | "header_annual";
      /** Pagos de interés que la ficha saltea y sus números confirman. */
      readonly paymentsFilled: number;
      /** Tasa mensual de lo que capitaliza; `null` si paga cupones. */
      readonly monthlyRate: number | null;
    }
  | { readonly ok: false; readonly gap: BondScheduleGap };

const PAYMENTS_PER_YEAR: Readonly<Record<string, number>> = {
  annual: 1,
  semi_annual: 2,
  semiannual: 2,
  quarterly: 4,
  monthly: 12,
};
const INDEXED = new Set(["cer", "dolar_linked", "tamar"]);

const gap = (value: BondScheduleGap): BondSchedule => ({
  ok: false,
  gap: value,
});

export function bondSchedule(
  sheet: IolInstrumentSheet,
  settlesOn: string,
  options: { readonly unadjusted: boolean } = { unadjusted: false },
): BondSchedule {
  const { unadjusted } = options;
  if (unadjusted && sheet.payments.length === 0) {
    return singlePayment(sheet, settlesOn);
  }
  if (
    !unadjusted &&
    (sheet.couponType === "floating" ||
      (sheet.bondType !== null && INDEXED.has(sheet.bondType)))
  ) {
    return gap("indexed");
  }
  if (sheet.payments.length === 0) return capitalizing(sheet, settlesOn);
  if (
    sheet.issueDate === null ||
    sheet.maturityDate === null ||
    (sheet.dayCount !== "30/360" && sheet.dayCount !== "ACT/365")
  ) {
    return gap("schedule_incomplete");
  }
  const perYear =
    PAYMENTS_PER_YEAR[sheet.couponFrequency ?? ""] ??
    // Cero cupón: no hay período que medir.
    (sheet.payments.every((row) => Number(row.coupon) === 0) ? 1 : undefined);
  if (perYear === undefined) return gap("frequency_unknown");

  const published: ScheduleRow[] = [];
  for (const row of sheet.payments) {
    if (row.amortization === null || row.coupon === null) {
      return gap("schedule_incomplete");
    }
    published.push({
      number: row.number,
      on: row.on,
      amortization: Number(row.amortization),
      coupon: Number(row.coupon),
    });
  }
  published.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
  if (new Set(published.map((row) => row.on)).size !== published.length) {
    return gap("repeated_payment_date");
  }
  const last = published.at(-1)!.on;
  if (last <= settlesOn) return gap("schedule_ended");
  if (
    Math.abs(calendarDaysBetween(last, sheet.maturityDate)) >
    MATURITY_TOLERANCE_DAYS
  ) {
    return gap("schedule_misses_maturity");
  }
  const amortized = published.reduce(
    (total, row) => total + row.amortization,
    0,
  );
  if (Math.abs(amortized - 100) > AMORTIZATION_TOLERANCE) {
    return gap("amortization_not_100");
  }

  const rows = withSkippedPayments(
    published,
    sheet.issueDate,
    settlesOn,
    12 / perYear,
  );
  if (rows === null) return gap("payments_missing");
  const basis = couponBasis(sheet, rows, perYear);
  if (basis === null) return gap("coupon_contradicts");
  const scale = basis === "header_annual" ? perYear : 1;

  let outstanding = 100;
  let left = 100;
  let accruesFrom = sheet.issueDate;
  const flows: BondCashflow[] = [];
  let currentCoupon: number | null = null;
  for (const row of rows) {
    if (row.on > settlesOn) {
      currentCoupon ??= row.coupon * scale;
      flows.push({
        on: row.on,
        interest: (left * row.coupon * scale) / 100 / perYear,
        amortization: row.amortization,
      });
    } else {
      outstanding -= row.amortization;
      if (row.on > accruesFrom) accruesFrom = row.on;
    }
    left -= row.amortization;
  }
  return {
    ok: true,
    flows,
    outstanding,
    currentCoupon: currentCoupon!,
    accruesFrom,
    dayCount: sheet.dayCount,
    couponBasis: basis,
    paymentsFilled: rows.length - published.length,
    monthlyRate: null,
  };
}

/** Una letra a descuento que ajusta: devuelve el 100 % ajustado al vencer. */
function singlePayment(
  sheet: IolInstrumentSheet,
  settlesOn: string,
): BondSchedule {
  const { issueDate, maturityDate } = sheet;
  if (issueDate === null || maturityDate === null) {
    return gap("schedule_incomplete");
  }
  if (maturityDate <= settlesOn) return gap("schedule_ended");
  return {
    ok: true,
    flows: [{ on: maturityDate, interest: 0, amortization: 100 }],
    outstanding: 100,
    currentCoupon: 0,
    accruesFrom: issueDate,
    dayCount: "30/360",
    couponBasis: "schedule",
    paymentsFilled: 0,
    monthlyRate: null,
  };
}

type ScheduleRow = {
  readonly number: number | null;
  readonly on: string;
  readonly amortization: number;
  readonly coupon: number;
};

/** Los pagos con los que la ficha saltea, o `null` si no se sabe cuáles son. */
function withSkippedPayments(
  published: readonly ScheduleRow[],
  issueDate: string,
  settlesOn: string,
  periodMonths: number,
): readonly ScheduleRow[] | null {
  const rows: ScheduleRow[] = [];
  let previous: ScheduleRow | null = null;
  for (const row of published) {
    const months =
      calendarDaysBetween(previous?.on ?? issueDate, row.on) / DAYS_PER_MONTH;
    // Sin cupón no hay interés que pueda faltar.
    const pays = row.coupon !== 0 || (previous?.coupon ?? 0) !== 0;
    if (
      pays &&
      row.on > settlesOn &&
      months > periodMonths * PERIOD_TOLERANCE
    ) {
      if (
        previous === null ||
        previous.number === null ||
        row.number === null ||
        previous.coupon !== row.coupon
      ) {
        return null;
      }
      const steps = row.number - previous.number;
      if (steps < 2 || Math.round(months) !== steps * periodMonths) return null;
      for (let step = 1; step < steps; step += 1) {
        rows.push({
          number: previous.number + step,
          on: addMonths(previous.on, step * periodMonths),
          amortization: 0,
          coupon: row.coupon,
        });
      }
    }
    rows.push(row);
    previous = row;
  }
  return rows;
}

/** El mismo día, `months` meses después; el último si ese mes no lo tiene. */
function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Los pesos que un bono o una letra a tasa fija devuelve en su único pago. */
function capitalizing(
  sheet: IolInstrumentSheet,
  settlesOn: string,
): BondSchedule {
  const { issueDate, maturityDate } = sheet;
  const monthlyRate =
    sheet.subtype === "bill" && sheet.couponType === "fixed"
      ? Number(sheet.billRate ?? 0)
      : sheet.subtype === "bond" && sheet.couponType === "zero"
        ? Number(sheet.couponRate ?? 0) / 12
        : null;
  if (monthlyRate === null) return gap("no_schedule");
  // Sin tasa es una letra que ajusta por dólar o CER.
  if (monthlyRate <= 0) return gap("indexed");
  if (issueDate === null || maturityDate === null) {
    return gap("schedule_incomplete");
  }
  if (maturityDate <= settlesOn) return gap("schedule_ended");
  return {
    ok: true,
    flows: [
      {
        on: maturityDate,
        interest: capitalized(monthlyRate, issueDate, maturityDate),
        amortization: 100,
      },
    ],
    outstanding: 100,
    currentCoupon: monthlyRate * 1200,
    accruesFrom: issueDate,
    dayCount: "30/360",
    couponBasis: "schedule",
    paymentsFilled: 0,
    monthlyRate,
  };
}

/** Interés acumulado por cada 100 de una tasa mensual que capitaliza. */
export const capitalized = (monthlyRate: number, from: string, to: string) =>
  100 * ((1 + monthlyRate) ** (days360(from, to) / 30) - 1);

export function days360(from: string, to: string): number {
  const [y1, m1, d1] = from.split("-").map(Number) as [number, number, number];
  const [y2, m2, d2] = to.split("-").map(Number) as [number, number, number];
  const start = Math.min(d1, 30);
  const end = d2 === 31 && start === 30 ? 30 : d2;
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (end - start);
}

/**
 * Sólo las ON se comparan contra el encabezado. En los bonos públicos con cupón
 * creciente el encabezado trae un único número que no es el de ningún tramo.
 */
function couponBasis(
  sheet: IolInstrumentSheet,
  rows: readonly { readonly coupon: number }[],
  perYear: number,
): "schedule" | "header_annual" | null {
  if (sheet.subtype !== "note") return "schedule";
  if (sheet.couponRate === null) return null;
  const header = Number(sheet.couponRate) * 100;
  const close = (value: number) => Math.abs(value - header) <= COUPON_ROUNDING;
  if (rows.some((row) => close(row.coupon))) return "schedule";
  return perYear > 1 && rows.every((row) => close(row.coupon * perYear))
    ? "header_annual"
    : null;
}
