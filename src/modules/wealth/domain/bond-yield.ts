import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import { capitalized, days360, type BondSchedule } from "./bond-schedule";

/**
 * TIR, duration, intereses corridos y paridad (`bond-yield-1.2.0`, `F16-04`).
 *
 * TIR efectiva anual, descontando por días corridos sobre 365 desde la
 * liquidación: es la convención de IOL, reproducida al redondeo sobre su panel.
 * El precio es el que se paga, con los corridos adentro, por cada 100 de nominal
 * original y en la moneda en que paga el bono: el tipo de cambio lo pone quien
 * llama.
 *
 * En lo que ajusta, `scale` es cuántos pesos vale hoy cada unidad de un pago: la TIR
 * queda por encima de la inflación o en dólares, y los importes, en pesos.
 *
 * Trabaja en `number`, como el AVM: es una tasa para comparar, nunca un importe.
 */
export const BOND_YIELD_VERSION = "bond-yield-1.2.0";

const LOWEST = -0.95;
const HIGHEST = 10;
const STEPS = 80;

export type BondYield = {
  /** Todas en porcentaje, con cuatro decimales. */
  readonly tir: string;
  /** La TIR de quien paga además la comisión de compra. */
  readonly tirAfterFee: string | null;
  /** En años. */
  readonly macaulay: string;
  readonly modified: string;
  /** Por cada 100 de nominal original. */
  readonly accrued: string;
  readonly cleanPrice: string;
  readonly technicalValue: string;
  readonly parity: string;
};

export type BondYieldResult =
  | { readonly ok: true; readonly value: BondYield }
  | {
      readonly ok: false;
      readonly gap: "price_not_positive" | "yield_out_of_bounds";
    };

export function bondYield(input: {
  readonly schedule: Extract<BondSchedule, { ok: true }>;
  readonly settlesOn: string;
  readonly price: number;
  /** Comisión e IVA de la compra, en porcentaje del monto. */
  readonly feePercent?: number;
  readonly scale?: number;
}): BondYieldResult {
  const { schedule, settlesOn, scale = 1 } = input;
  const price = input.price / scale;
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, gap: "price_not_positive" };
  }
  const flows = schedule.flows.map((flow) => ({
    years: calendarDaysBetween(settlesOn, flow.on) / 365,
    amount: flow.interest + flow.amortization,
  }));
  const rate = solve(flows, price);
  if (rate === null) return { ok: false, gap: "yield_out_of_bounds" };
  const afterFee =
    input.feePercent === undefined
      ? null
      : solve(flows, price * (1 + input.feePercent / 100));

  const macaulay =
    flows.reduce(
      (total, flow) =>
        total + (flow.years * flow.amount) / (1 + rate) ** flow.years,
      0,
    ) / presentValue(flows, rate);
  const accrued =
    schedule.monthlyRate === null
      ? ((schedule.outstanding * schedule.currentCoupon) / 100) *
        yearFraction(schedule.dayCount, schedule.accruesFrom, settlesOn)
      : capitalized(schedule.monthlyRate, schedule.accruesFrom, settlesOn);
  const technicalValue = schedule.outstanding + accrued;

  return {
    ok: true,
    value: {
      tir: print(rate * 100),
      tirAfterFee: afterFee === null ? null : print(afterFee * 100),
      macaulay: print(macaulay),
      modified: print(macaulay / (1 + rate)),
      accrued: print(accrued * scale),
      cleanPrice: print((price - accrued) * scale),
      technicalValue: print(technicalValue * scale),
      parity: print((price / technicalValue) * 100),
    },
  };
}

type Flow = { readonly years: number; readonly amount: number };

const presentValue = (flows: readonly Flow[], rate: number) =>
  flows.reduce(
    (total, flow) => total + flow.amount / (1 + rate) ** flow.years,
    0,
  );

/** Bisección de pasos fijos entre límites declarados: el valor baja si la tasa sube. */
function solve(flows: readonly Flow[], price: number): number | null {
  if (
    presentValue(flows, LOWEST) < price ||
    presentValue(flows, HIGHEST) > price
  ) {
    return null;
  }
  let low = LOWEST;
  let high = HIGHEST;
  for (let step = 0; step < STEPS; step += 1) {
    const middle = (low + high) / 2;
    if (presentValue(flows, middle) > price) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function yearFraction(
  dayCount: "30/360" | "ACT/365",
  from: string,
  to: string,
): number {
  return dayCount === "ACT/365"
    ? calendarDaysBetween(from, to) / 365
    : days360(from, to) / 360;
}

/** Sin `-0.0000`. */
export const print = (value: number) =>
  (Number(value.toFixed(4)) + 0).toFixed(4);
