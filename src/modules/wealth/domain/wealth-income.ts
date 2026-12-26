import {
  createDecimalOperations,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import { collectionKind, type CollectionKind } from "./fixed-income-flows";
import type { IolMovement } from "./iol-movements";

/**
 * Lo cobrado por mes (`wealth-income-1.0.0`, `F16-09`): rentas, capital y dividendos,
 * cada cobro al MEP de su día. El capital que vuelve se separa: no es ganancia.
 */
export const WEALTH_INCOME_VERSION = "wealth-income-1.0.0";
export const INCOME_MONTHS = 12;

const { parseDecimal, divide, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "wealth-income";
const parse = (value: string) => parseDecimal(value, PATH);

export type IncomeMonth = Readonly<Record<CollectionKind, string>> & {
  /** `2026-12`. */
  readonly key: string;
};
export type WealthIncome = {
  readonly months: readonly IncomeMonth[];
  readonly total: Readonly<Record<CollectionKind, string>>;
  /** Cobros sin el dólar de su día, o en otra moneda: no están en las sumas. */
  readonly withoutRate: number;
};

export function firstIncomeDay(on: string): string {
  let month = `${on.slice(0, 7)}-01`;
  for (let left = INCOME_MONTHS - 1; left > 0; left -= 1) {
    month = `${subtractDays(month, 1).slice(0, 7)}-01`;
  }
  return month;
}

export function collectedByMonth(input: {
  readonly movements: readonly IolMovement[];
  /** Pesos por dólar de cada día. */
  readonly mep: ReadonlyMap<string, string>;
  readonly currency: "USD" | "ARS";
  readonly on: string;
}): WealthIncome {
  const from = firstIncomeDay(input.on);
  const empty = (): Record<CollectionKind, Dec> => ({
    interest: ZERO,
    amortization: ZERO,
    dividend: ZERO,
  });
  const months = new Map<string, Record<CollectionKind, Dec>>();
  for (let day = from; day <= input.on;) {
    months.set(day.slice(0, 7), empty());
    day = `${subtractDays(day, -32).slice(0, 7)}-01`;
  }
  const total = empty();
  let withoutRate = 0;
  for (const row of input.movements) {
    const kind = collectionKind(row);
    const month = months.get(row.on.slice(0, 7));
    if (kind === null || month === undefined || row.on > input.on) continue;
    const amount = parse(row.amount!);
    const rate = input.mep.get(row.on);
    let value: Dec | null = null;
    if (row.currency === input.currency) value = amount;
    else if (
      rate !== undefined &&
      parse(rate).greaterThan(ZERO) &&
      (row.currency === "USD" || row.currency === "ARS")
    ) {
      value =
        row.currency === "USD"
          ? amount.times(parse(rate))
          : divide(amount, parse(rate), PATH);
    }
    if (value === null) {
      withoutRate += 1;
      continue;
    }
    month[kind] = month[kind].plus(value);
    total[kind] = total[kind].plus(value);
  }
  const show = (amounts: Record<CollectionKind, Dec>) => ({
    interest: toFixedScale(amounts.interest, 2, PATH),
    amortization: toFixedScale(amounts.amortization, 2, PATH),
    dividend: toFixedScale(amounts.dividend, 2, PATH),
  });
  return {
    months: [...months].map(([key, amounts]) => ({ key, ...show(amounts) })),
    total: show(total),
    withoutRate,
  };
}
