import {
  createDecimalOperations,
  ZERO,
} from "@/modules/numeric/domain/decimal-policy";
import {
  calendarDaysBetween,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import {
  measureReturns,
  wealthSeries,
  type Level,
  type ReturnsSeriesResult,
  type WealthReturnsResult,
} from "@/modules/wealth/domain/wealth-returns";

import type { SavingsValueDay } from "./savings-history";

/**
 * Cuánto se puso y cuánto rindió, del valor diario de Balanz (`savings-returns-1.0.0`,
 * `F17-03`). El cálculo es el de Patrimonio (`wealth-twr-daily`, `wealth-xirr`); acá
 * sólo se arma su entrada.
 *
 * Balanz no publica los aportes con el valor, pero sí lo ganado: lo que cambió el valor
 * y no la ganancia es lo que entró o salió ese día, en dólares y valuado por Balanz.
 * Una transferencia de títulos cae ahí también, y no en lo ganado.
 */
export const SAVINGS_RETURNS_VERSION = "savings-returns-1.0.0";
/**
 * Un aporte de menos de esto es redondeo: una caución o un cambio de dólar mueven
 * centavos entre las dos series.
 */
export const MIN_FLOW_USD = "5";
/** Un hueco más largo que un feriado largo no se rellena. */
export const MAX_GAP_DAYS = 10;

const { parseDecimal, formatDecimal } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "savings-returns";
const parse = (value: string) => parseDecimal(value, PATH);

export type SavingsDay = {
  readonly on: string;
  readonly valueUsd: string;
  /** Lo que entró menos lo que salió. `null` si no se pudo saber. */
  readonly netUsd: string | null;
};

/**
 * Los días cerrados de una lectura. El de hoy no entra: su valor todavía se mueve. El
 * primero de la cuenta se compara con cero.
 */
export function savingsDaysOf(
  days: readonly SavingsValueDay[],
  today: string,
): SavingsDay[] {
  return days
    .filter(({ on }) => on < today)
    .map(({ on, valueUsd, gainUsd }, index): SavingsDay => {
      const before = index === 0 ? null : days[index - 1]!;
      const previousGain = before === null ? "0" : before.gainUsd;
      const netUsd =
        gainUsd === null || previousGain === null
          ? null
          : formatDecimal(
              parse(valueUsd)
                .minus(before === null ? ZERO : parse(before.valueUsd))
                .minus(parse(gainUsd).minus(parse(previousGain))),
              PATH,
            );
      return { on, valueUsd, netUsd };
    });
}

/** Un día del cálculo de Patrimonio, con todo en dólares: el MEP no interviene. */
function accountDay(date: string, valueUsd: string, net: string) {
  const flow = parse(net);
  const counts = flow.abs().greaterThanOrEqualTo(parse(MIN_FLOW_USD));
  const amount = (value: typeof flow) =>
    counts && value.greaterThan(ZERO) ? formatDecimal(value, PATH) : "0";
  return {
    date,
    equityArs: "0",
    equityMep: valueUsd,
    equityCcl: "0",
    mep: "1",
    ccl: "0",
    depositsArs: "0",
    depositsUsd: amount(flow),
    withdrawalsArs: "0",
    withdrawalsUsd: amount(flow.negated()),
    pledged: false,
  } satisfies IolAccountDay;
}

type SavingsReturnsInput = {
  /** Ascendente. */
  readonly days: readonly SavingsDay[];
  /** S&P 500 con dividendos, en dólares. */
  readonly sp500: readonly Level[];
};

/** Desde que se abrió la cuenta. */
export function buildSavingsReturns(
  input: SavingsReturnsInput,
): WealthReturnsResult {
  const result = savingsSeries(input);
  return result.ok ? measureReturns(result.series) : result;
}

/** Los días de la cuenta, para medir el período que se quiera. */
export function savingsSeries(input: SavingsReturnsInput): ReturnsSeriesResult {
  // Antes de un día sin aporte conocido no se mide: ese día es el punto de partida.
  const known = input.days.slice(
    Math.max(
      0,
      input.days.findLastIndex(({ netUsd }) => netUsd === null),
    ),
  );
  const first = known[0];
  if (first === undefined) return { ok: false, gap: "no_history" };
  const rows: IolAccountDay[] = [];
  // La víspera de la apertura vale cero, así el primer aporte cuenta como aporte.
  if (first.netUsd !== null)
    rows.push(accountDay(subtractDays(first.on, 1), "0", "0"));
  for (const [index, day] of known.entries()) {
    const before = known[index - 1];
    if (before !== undefined) {
      const gap = calendarDaysBetween(before.on, day.on);
      if (gap > MAX_GAP_DAYS) return { ok: false, gap: "missing_day" };
      // Un fin de semana o un feriado vale lo del último cierre: no hay rendimiento.
      for (let left = gap - 1; left > 0; left -= 1)
        rows.push(accountDay(subtractDays(day.on, left), before.valueUsd, "0"));
    }
    rows.push(accountDay(day.on, day.valueUsd, day.netUsd ?? "0"));
  }
  return wealthSeries({
    holders: [{ holderId: "balanz", days: rows }],
    currency: "USD",
    sp500: input.sp500,
    inflation: [],
  });
}
