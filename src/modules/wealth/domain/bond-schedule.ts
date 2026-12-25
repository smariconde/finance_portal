import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import type { IolInstrumentSheet } from "./iol-instrument-sheet";

/**
 * De la ficha de IOL a los pagos que faltan (`bond-schedule-1.0.0`, `F16-04`),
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
 */
export const BOND_SCHEDULE_VERSION = "bond-schedule-1.0.0";

/** El encabezado viene redondeado a un decimal: 8,75 figura como 8,8. */
const COUPON_ROUNDING = 0.0501;
const MATURITY_TOLERANCE_DAYS = 7;
const AMORTIZATION_TOLERANCE = 0.5;

export type BondScheduleGap =
  | "no_schedule"
  /** CER, dólar linked o tasa variable: el pago depende de un índice. */
  | "indexed"
  | "schedule_incomplete"
  | "frequency_unknown"
  | "repeated_payment_date"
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
): BondSchedule {
  if (
    sheet.couponType === "floating" ||
    (sheet.bondType !== null && INDEXED.has(sheet.bondType))
  ) {
    return gap("indexed");
  }
  if (sheet.payments.length === 0) return gap("no_schedule");
  if (
    sheet.issueDate === null ||
    sheet.maturityDate === null ||
    (sheet.dayCount !== "30/360" && sheet.dayCount !== "ACT/365")
  ) {
    return gap("schedule_incomplete");
  }
  const perYear = PAYMENTS_PER_YEAR[sheet.couponFrequency ?? ""];
  if (perYear === undefined) return gap("frequency_unknown");

  const rows: { on: string; amortization: number; coupon: number }[] = [];
  for (const row of sheet.payments) {
    if (row.amortization === null || row.coupon === null) {
      return gap("schedule_incomplete");
    }
    rows.push({
      on: row.on,
      amortization: Number(row.amortization),
      coupon: Number(row.coupon),
    });
  }
  rows.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
  if (new Set(rows.map((row) => row.on)).size !== rows.length) {
    return gap("repeated_payment_date");
  }
  const last = rows.at(-1)!.on;
  if (last <= settlesOn) return gap("schedule_ended");
  if (
    Math.abs(calendarDaysBetween(last, sheet.maturityDate)) >
    MATURITY_TOLERANCE_DAYS
  ) {
    return gap("schedule_misses_maturity");
  }
  const amortized = rows.reduce((total, row) => total + row.amortization, 0);
  if (Math.abs(amortized - 100) > AMORTIZATION_TOLERANCE) {
    return gap("amortization_not_100");
  }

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
  };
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
