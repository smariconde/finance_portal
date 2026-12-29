import {
  createDecimalOperations,
  ONE,
  sum,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import {
  calendarDaysBetween as daysBetween,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";

import type { IolAccountDay } from "./iol-account";

/**
 * Cuánto se puso y cuánto rindió (`F16-09`, ADR 0093 §5), sobre el valor diario que
 * publica IOL. Un ingreso cuenta desde el comienzo del día y un retiro hasta el final:
 * IOL ya los muestra en el valor de ese mismo día.
 *
 * - `wealth-twr-daily-1.0.0`: encadena el rendimiento de cada día. Dice cómo anduvo lo
 *   elegido, sin importar cuándo entró la plata.
 * - `wealth-xirr-1.0.0`: la tasa que explica el valor final con los aportes en sus
 *   fechas. Dice cómo le fue a la plata puesta.
 */
export const WEALTH_TWR_VERSION = "wealth-twr-daily-1.0.0";
export const WEALTH_XIRR_VERSION = "wealth-xirr-1.0.0";
/** Antes de un año no se anualiza. */
export const ANNUALIZE_FROM_DAYS = 365;
const YEAR = 365;
/** Límites del rendimiento del período: pierde casi todo o se multiplica por once. */
const LOWEST = -0.9999;
const HIGHEST = 10;
const SCAN_STEPS = 400;
/** Días entre la salida de una cuenta y la entrada en la otra. */
const TRANSFER_DAYS = 5;
/** Un nivel de referencia más viejo que esto no se usa. */
const MAX_LEVEL_AGE_DAYS = 7;

const { parseDecimal, divide, toFixedScale, formatDecimal } =
  createDecimalOperations((code, message) => new Error(`${code}: ${message}`));
const PATH = "wealth-returns";
const parse = (value: string) => parseDecimal(value, PATH);
const cents = (value: Dec) => toFixedScale(value, 2, PATH);

export type ReturnCurrency = "USD" | "ARS";
export type HolderDays = {
  readonly holderId: string;
  readonly days: readonly IolAccountDay[];
};

type Day = {
  readonly date: string;
  readonly value: Dec;
  /** Lo que entró menos lo que salió. */
  readonly net: Dec;
  /** Pesos por dólar. */
  readonly mep: Dec;
};

export type ReturnsGap =
  /** Nunca se leyó la historia de una cuenta. */
  | "no_history"
  /** Las historias de las cuentas no se pisan, o hay un solo día. */
  | "too_short"
  | "missing_day"
  | "mep_missing"
  /** Nunca hubo plata en el período. */
  | "no_money";
export type TwrGap =
  /** Apareció valor sin un ingreso que lo explique. */
  "value_without_deposit";
export type XirrGap = "no_root" | "multiple_roots";

export type Rate<Gap extends string> =
  | {
      readonly ok: true;
      /** Del período, como fracción. */
      readonly period: number;
      /** `null` con menos de un año. */
      readonly annual: number | null;
    }
  | { readonly ok: false; readonly gap: Gap };

export type ReturnPoint = {
  readonly on: string;
  /** Lo que había al empezar más lo aportado, menos lo retirado. */
  readonly contributed: string;
  readonly value: string;
};

export type ReferenceKey = "cash_usd" | "sp500" | "inflation";
export type ReferenceGap =
  | "no_level"
  /** Con esos retiros la referencia se quedaba sin plata. */
  | "overdrawn";
/** Los mismos aportes, en las mismas fechas, puestos en otra cosa. */
export type Reference = {
  readonly key: ReferenceKey;
  readonly result:
    | {
        readonly ok: true;
        /** Hasta qué día llega: la inflación se publica más tarde. */
        readonly on: string;
        readonly value: string;
        /** La cartera ese mismo día. */
        readonly portfolio: string;
        /** La cartera menos la referencia. */
        readonly difference: string;
      }
    | { readonly ok: false; readonly gap: ReferenceGap };
};

/** Un nivel por fecha, ascendente. */
export type Level = { readonly on: string; readonly value: string };

export type WealthReturns = {
  readonly currency: ReturnCurrency;
  readonly from: string;
  readonly to: string;
  readonly days: number;
  /** Lo que ya había el primer día. */
  readonly opening: string;
  readonly deposits: string;
  readonly withdrawals: string;
  readonly contributed: string;
  readonly value: string;
  readonly gain: string;
  readonly twr: Rate<TwrGap>;
  readonly xirr: Rate<XirrGap>;
  readonly points: readonly ReturnPoint[];
  readonly references: readonly Reference[];
};
export type WealthReturnsResult =
  | { readonly ok: true; readonly returns: WealthReturns }
  | { readonly ok: false; readonly gap: ReturnsGap };

/** Un día de las cuentas ya sumadas, en la moneda elegida. */
export type SeriesDay = {
  readonly date: string;
  readonly value: string;
  readonly net: string;
  readonly mep: string;
};
/** Lo que hace falta para medir cualquier período sin volver a leer nada. */
export type ReturnsSeries = {
  readonly currency: ReturnCurrency;
  /** Todos los días, seguidos y ascendentes. */
  readonly days: readonly SeriesDay[];
  /** S&P 500 con dividendos, en dólares. */
  readonly sp500: readonly Level[];
  /** Inflación mensual de Argentina, en porcentaje. */
  readonly inflation: readonly Level[];
};
export type ReturnsSeriesResult =
  | { readonly ok: true; readonly series: ReturnsSeries }
  | { readonly ok: false; readonly gap: ReturnsGap };

type ReturnsInput = {
  readonly holders: readonly HolderDays[];
} & Omit<ReturnsSeries, "days">;

type Combined =
  | { readonly ok: true; readonly days: readonly Day[] }
  | { readonly ok: false; readonly gap: ReturnsGap };

/**
 * Suma las cuentas día por día, donde todas tienen historia. Un traspaso del mismo
 * día se cancela en la suma.
 */
function combine(
  holders: readonly HolderDays[],
  currency: ReturnCurrency,
): Combined {
  if (holders.length === 0 || holders.some(({ days }) => days.length === 0)) {
    return { ok: false, gap: "no_history" };
  }
  const books = holders.map(({ days }) => {
    const dates = days.map(({ date }) => date).sort();
    return {
      byDate: new Map(days.map((day) => [day.date, day])),
      first: dates[0]!,
      last: dates.at(-1)!,
    };
  });
  const from = books
    .map(({ first }) => first)
    .sort()
    .at(-1)!;
  const to = books.map(({ last }) => last).sort()[0]!;
  if (from >= to) return { ok: false, gap: "too_short" };
  const days: Day[] = [];
  for (let date = from; date <= to; date = subtractDays(date, -1)) {
    let value = ZERO;
    let net = ZERO;
    let mep = ZERO;
    for (const { byDate } of books) {
      const row = byDate.get(date);
      if (row === undefined) return { ok: false, gap: "missing_day" };
      mep = parse(row.mep);
      const ars = parse(row.depositsArs).minus(parse(row.withdrawalsArs));
      const usd = parse(row.depositsUsd).minus(parse(row.withdrawalsUsd));
      const moves = !ars.isZero() || !usd.isZero();
      if (moves && !mep.greaterThan(ZERO)) {
        return { ok: false, gap: "mep_missing" };
      }
      value = value.plus(
        parse(currency === "USD" ? row.equityMep : row.equityArs),
      );
      if (moves) {
        net = net.plus(
          currency === "USD"
            ? usd.plus(divide(ars, mep, PATH))
            : ars.plus(usd.times(mep)),
        );
      }
    }
    days.push({ date, value, net, mep });
  }
  return funded(days);
}

function funded(days: readonly Day[]): Combined {
  // Antes de la primera plata no hay nada que medir.
  const first = days.findIndex(
    ({ value, net }) => !value.isZero() || !net.isZero(),
  );
  if (first === -1) return { ok: false, gap: "no_money" };
  // La víspera entra con valor cero, así el primer día también cuenta.
  const kept = days.slice(Math.max(0, first - 1));
  return kept.length < 2
    ? { ok: false, gap: "too_short" }
    : { ok: true, days: kept };
}

const annualOf = (period: number, days: number) =>
  days < ANNUALIZE_FROM_DAYS ? null : (1 + period) ** (YEAR / days) - 1;

function timeWeighted(days: readonly Day[], total: number): Rate<TwrGap> {
  let growth = ONE;
  for (const [index, { value, net }] of days.entries()) {
    const inflow = net.greaterThan(ZERO) ? net : ZERO;
    const outflow = net.lessThan(ZERO) ? net.negated() : ZERO;
    if (index === 0) continue;
    const before = days[index - 1]!.value.plus(inflow);
    const after = value.plus(outflow);
    if (before.isZero() && after.isZero()) continue;
    if (!before.greaterThan(ZERO)) {
      return { ok: false, gap: "value_without_deposit" };
    }
    growth = growth.times(divide(after, before, PATH));
  }
  const period = growth.minus(ONE).toNumber();
  return {
    ok: true,
    period,
    annual: annualOf(period, total),
  };
}

export type CashFlow = {
  /** Días desde el comienzo. */
  readonly day: number;
  /** Lo que se puso; negativo si se retiró. */
  readonly amount: number;
};

/**
 * Resuelve `Σ aporte × (1 + p) ^ (lo que falta ÷ total) = valor`, con `p` el
 * rendimiento de todo el período: así un plazo corto no pide una tasa anual enorme.
 */
export function moneyWeighted(
  flows: readonly CashFlow[],
  value: number,
  days: number,
): Rate<XirrGap> {
  const gap = (rate: number) =>
    flows.reduce(
      (total, { day, amount }) =>
        total + amount * (1 + rate) ** ((days - day) / days),
      0,
    ) - value;
  const [low, high] = [Math.log(1 + LOWEST), Math.log(1 + HIGHEST)];
  const at = (step: number) =>
    Math.exp(low + ((high - low) * step) / SCAN_STEPS) - 1;
  const scale =
    flows.reduce((total, { amount }) => total + Math.abs(amount), 0) +
    Math.abs(value);
  if (days <= 0 || scale === 0) return { ok: false, gap: "no_root" };
  const roots: (readonly [number, number])[] = [];
  // Un cero exacto toma el signo del punto anterior: es una raíz, no dos.
  let previous = { rate: at(0), sign: Math.sign(gap(at(0))) };
  for (let step = 1; step <= SCAN_STEPS; step += 1) {
    const rate = at(step);
    const sign = Math.sign(gap(rate));
    if (sign === 0) continue;
    if (previous.sign !== 0 && sign !== previous.sign) {
      roots.push([previous.rate, rate]);
    }
    previous = { rate, sign };
  }
  if (roots.length !== 1) {
    return {
      ok: false,
      gap: roots.length === 0 ? "no_root" : "multiple_roots",
    };
  }
  let [from, to] = roots[0]!;
  const rising = gap(to) > 0;
  for (let step = 0; step < 100; step += 1) {
    const middle = (from + to) / 2;
    if (gap(middle) > 0 === rising) to = middle;
    else from = middle;
  }
  const period = (from + to) / 2;
  return { ok: true, period, annual: annualOf(period, days) };
}

/** El último nivel publicado hasta ese día, si no es viejo. */
function levelOn(levels: readonly Level[], on: string): Dec | null {
  let [low, high] = [0, levels.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (levels[middle]!.on <= on) low = middle + 1;
    else high = middle;
  }
  const found = levels[low - 1];
  return found === undefined || daysBetween(found.on, on) > MAX_LEVEL_AGE_DAYS
    ? null
    : parse(found.value);
}

/**
 * Compra y vende unidades de una referencia con los mismos movimientos, hasta el
 * último día que tiene nivel.
 */
function invest(
  key: ReferenceKey,
  all: readonly Day[],
  levelAt: (day: Day) => Dec | null,
): Reference {
  const until = all.findLastIndex((day) => levelAt(day) !== null);
  if (until < 1) return { key, result: { ok: false, gap: "no_level" } };
  const days = all.slice(0, until + 1);
  let units = ZERO;
  for (const [index, day] of days.entries()) {
    const amount = index === 0 ? day.value : day.net;
    if (amount.isZero()) continue;
    const level = levelAt(day);
    if (level === null || !level.greaterThan(ZERO)) {
      return { key, result: { ok: false, gap: "no_level" } };
    }
    units = units.plus(divide(amount, level, PATH));
    if (units.lessThan(ZERO)) {
      return { key, result: { ok: false, gap: "overdrawn" } };
    }
  }
  const last = days.at(-1)!;
  const value = units.times(levelAt(last)!);
  return {
    key,
    result: {
      ok: true,
      on: last.date,
      value: cents(value),
      portfolio: cents(last.value),
      difference: cents(last.value.minus(value)),
    },
  };
}

const monthOf = (date: string) => date.slice(0, 7);

/** El nivel de precios por mes, de la inflación mensual en porcentaje. */
export function priceLevels(
  inflation: readonly Level[],
): ReadonlyMap<string, Dec> {
  const levels = new Map<string, Dec>();
  let level = ONE;
  let previous: string | null = null;
  for (const { on, value } of inflation) {
    // Un mes que falta corta la cadena: se empieza de nuevo desde ahí.
    if (
      previous !== null &&
      monthOf(subtractDays(`${monthOf(on)}-01`, 1)) !== previous
    ) {
      levels.clear();
      level = ONE;
    }
    level = level.times(ONE.plus(divide(parse(value), parse("100"), PATH)));
    previous = monthOf(on);
    levels.set(previous, level);
  }
  return levels;
}

/** Las cuentas sumadas y sus referencias, para medir después el período que se quiera. */
export function wealthSeries({
  holders,
  currency,
  sp500,
  inflation,
}: ReturnsInput): ReturnsSeriesResult {
  const combined = combine(holders, currency);
  if (!combined.ok) return combined;
  const text = (value: Dec) => formatDecimal(value, PATH);
  return {
    ok: true,
    series: {
      currency,
      days: combined.days.map(({ date, value, net, mep }) => ({
        date,
        value: text(value),
        net: text(net),
        mep: text(mep),
      })),
      sp500,
      inflation,
    },
  };
}

/**
 * Lo mismo entre dos cierres: lo que había en `base` es el punto de partida, y cuenta
 * lo que pasó después, hasta `to` inclusive.
 */
export function measureReturns(
  series: ReturnsSeries,
  window: { readonly base: string; readonly to: string } | null = null,
): WealthReturnsResult {
  const combined = funded(
    series.days
      .filter(
        ({ date }) =>
          window === null || (date >= window.base && date <= window.to),
      )
      .map(({ date, value, net, mep }) => ({
        date,
        value: parse(value),
        net: parse(net),
        mep: parse(mep),
      })),
  );
  return combined.ok ? measure(combined.days, series) : combined;
}

export function buildWealthReturns(input: ReturnsInput): WealthReturnsResult {
  const combined = combine(input.holders, input.currency);
  return combined.ok ? measure(combined.days, input) : combined;
}

function measure(
  days: readonly Day[],
  input: Omit<ReturnsSeries, "days">,
): WealthReturnsResult {
  const { currency } = input;
  const first = days[0]!;
  const last = days.at(-1)!;
  const start = first.value.isZero() ? days[1]!.date : first.date;
  const total = daysBetween(start, last.date);
  // Lo que ya había el primer día leído, con lo que entró ese día: no es ganancia.
  const opening = first.value;
  const nets = days.slice(1).map(({ net }) => net);
  const deposits = sum(nets.filter((net) => net.greaterThan(ZERO)));
  const withdrawals = sum(nets.filter((net) => net.lessThan(ZERO))).negated();
  // Cada peso, al precio de su mes.
  const prices = priceLevels(input.inflation);
  let running = opening;
  const points = days.map(({ date, value, net }, index): ReturnPoint => {
    if (index > 0) running = running.plus(net);
    return { on: date, contributed: cents(running), value: cents(value) };
  });
  const flows = days.flatMap(({ date, net, value }, index): CashFlow[] => {
    const amount = index === 0 ? value : net;
    return amount.isZero()
      ? []
      : [{ day: daysBetween(start, date), amount: amount.toNumber() }];
  });
  const dollars = (level: Dec | null, { mep }: Day) =>
    level === null || currency === "USD"
      ? level
      : mep.greaterThan(ZERO)
        ? level.times(mep)
        : null;
  return {
    ok: true,
    returns: {
      currency,
      from: start,
      to: last.date,
      days: total,
      opening: cents(opening),
      deposits: cents(deposits),
      withdrawals: cents(withdrawals),
      contributed: cents(running),
      value: cents(last.value),
      gain: cents(last.value.minus(running)),
      twr: timeWeighted(days, total),
      xirr: moneyWeighted(flows, last.value.toNumber(), total),
      points,
      references: [
        invest("cash_usd", days, (day) => dollars(ONE, day)),
        invest("sp500", days, (day) =>
          dollars(levelOn(input.sp500, day.date), day),
        ),
        ...(currency === "ARS"
          ? [
              invest(
                "inflation",
                days,
                ({ date }) => prices.get(monthOf(date)) ?? null,
              ),
            ]
          : []),
      ],
    },
  };
}

export type PossibleTransfer = {
  readonly from: string;
  readonly to: string;
  readonly leftOn: string;
  readonly arrivedOn: string;
};

/**
 * Plata que salió de una cuenta y entró igual en la otra unos días después: puede ser
 * un traspaso. En el medio, el total parece un retiro y un aporte.
 */
export function possibleTransfers(
  holders: readonly HolderDays[],
): readonly PossibleTransfer[] {
  const zero = (value: string) => parse(value).isZero();
  return holders.flatMap((from) =>
    from.days
      .filter((day) => !zero(day.withdrawalsArs) || !zero(day.withdrawalsUsd))
      .flatMap((out) =>
        holders.flatMap((to) =>
          to.holderId === from.holderId
            ? []
            : to.days.flatMap((into): PossibleTransfer[] => {
                const wait = daysBetween(out.date, into.date);
                const same = (a: string, b: string) =>
                  !zero(a) && parse(a).equals(parse(b));
                return wait > 0 &&
                  wait <= TRANSFER_DAYS &&
                  (same(out.withdrawalsArs, into.depositsArs) ||
                    same(out.withdrawalsUsd, into.depositsUsd))
                  ? [
                      {
                        from: from.holderId,
                        to: to.holderId,
                        leftOn: out.date,
                        arrivedOn: into.date,
                      },
                    ]
                  : [];
              }),
        ),
      ),
  );
}
