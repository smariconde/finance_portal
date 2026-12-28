import { calendarDaysBetween } from "@/modules/temporal/domain/calendar-date";

import type { CatalogRow } from "./fixed-income-catalog";
import { competes } from "./fixed-income-catalog";
import type { FundReading } from "./idle-cash";
import type { Level } from "./wealth-returns";
import type { ScenarioBook } from "./wealth-scenarios";

/**
 * Lo que ya se sabe de cada clase, para leer al lado de lo que declaran los titulares
 * (`projection-references-1.0.0`, `F16-12`). Son datos de hoy o del pasado, en dólares
 * corrientes: ninguno se copia a un supuesto. En porcentaje por año; `null` es que
 * falta el dato, nunca cero.
 */
export type ProjectionReferences = {
  readonly sp500: {
    readonly percent: number;
    readonly from: string;
    readonly to: string;
  } | null;
  /** Prima implícita más tasa del Tesoro, de Damodaran. */
  readonly expectedEquity: {
    readonly percent: number;
    readonly year: string;
  } | null;
  /** TIR de los bonos y ON en dólares que ya se tienen, pesada por su valor. */
  readonly heldBonds: number | null;
  /** Mediana de las ON en dólares del catálogo que se pueden comprar. */
  readonly dollarNotes: number | null;
  /** Los fondos en dólares de mercado de dinero: el que menos y el que más rinde. */
  readonly dollarFunds: { readonly min: number; readonly max: number } | null;
};

const YEAR = 365.25;

export function annualizedLevels(
  levels: readonly Level[],
): ProjectionReferences["sp500"] {
  const first = levels[0];
  const last = levels.at(-1);
  if (first === undefined || last === undefined) return null;
  const days = calendarDaysBetween(first.on, last.on);
  // Antes de un año no se anualiza, igual que en Rendimiento.
  if (days < 365 || Number(first.value) <= 0) return null;
  return {
    percent:
      ((Number(last.value) / Number(first.value)) ** (YEAR / days) - 1) * 100,
    from: first.on,
    to: last.on,
  };
}

/** Las fracciones de la última fila anual que tenga las dos. */
export function expectedEquity(
  rows: readonly {
    readonly key: string;
    readonly values: Readonly<Record<string, string | null>>;
  }[],
): ProjectionReferences["expectedEquity"] {
  const latest = rows
    .filter(
      ({ key, values }) =>
        /^\d{4}$/u.test(key) &&
        values.implied_erp != null &&
        values.treasury_bond_rate != null,
    )
    .sort((a, b) => b.key.localeCompare(a.key))[0];
  return latest === undefined
    ? null
    : {
        percent:
          (Number(latest.values.implied_erp) +
            Number(latest.values.treasury_bond_rate)) *
          100,
        year: latest.key,
      };
}

export function heldBondYield(book: ScenarioBook | null): number | null {
  let value = 0;
  let weighted = 0;
  for (const { valueUsd, reaction } of book?.assets ?? []) {
    if (reaction.kind !== "dollar_bond") continue;
    value += valueUsd;
    weighted += valueUsd * reaction.tir;
  }
  return value > 0 ? weighted / value : null;
}

export function medianNoteYield(
  rows: readonly CatalogRow[] | null,
): number | null {
  const yields = (rows ?? [])
    .filter(competes)
    .map(({ reading }) => Number(reading!.tir))
    .sort((a, b) => a - b);
  if (yields.length === 0) return null;
  const middle = yields.length >> 1;
  return yields.length % 2 === 1
    ? yields[middle]!
    : (yields[middle - 1]! + yields[middle]!) / 2;
}

export function dollarFundRange(
  funds: readonly FundReading[],
): ProjectionReferences["dollarFunds"] {
  const rates = funds.flatMap(({ fund, result }) =>
    fund.kind === "money_market" && result !== null
      ? [Number(result.annual)]
      : [],
  );
  return rates.length === 0
    ? null
    : { min: Math.min(...rates), max: Math.max(...rates) };
}
