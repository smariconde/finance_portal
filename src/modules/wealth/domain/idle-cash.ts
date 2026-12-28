import {
  createDecimalOperations,
  HUNDRED,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import {
  calendarDaysBetween,
  subtractDays,
} from "@/modules/temporal/domain/calendar-date";

import { hasSession, settlesOnFrom } from "./byma-settlement";
import type { FundQuote } from "./cafci-funds";
import type { IolBalance, IolBalances } from "./iol-account";

/**
 * La plata sin invertir (`idle-cash-1.0.0`, ADR 0093, sección 8): cuánto hay libre
 * por cuenta y moneda, hasta cuándo queda quieta y qué dejaría cada salida en esos
 * días exactos. Informa; no coloca nada.
 */
export const IDLE_CASH_VERSION = "idle-cash-1.0.0";

/**
 * Tarifario de IOL leído el 2026-12-26 en invertironline.com/tarifas, en %. La
 * comisión es anual sobre lo colocado; el derecho de mercado, cada 90 días. El
 * tarifario suma IVA al derecho y, en general, a toda comisión.
 */
export const REPO_TARIFF = {
  version: "iol-repo-tariff-2026-12-26",
  readOn: "2026-12-26",
  annualCommission: { ARS: "1.8", USD: "0.4" },
  marketFeePer90Days: "0.045",
  vat: "21",
} as const;

export type CashCurrency = "ARS" | "USD";
/** El mínimo de una caución en IOL, medido el 2026-12-23. Debajo no se muestra. */
export const IDLE_FLOOR: Record<CashCurrency, string> = {
  ARS: "100000",
  USD: "100",
};
/** Una tasa o una cuotaparte más vieja no dice nada de hoy. */
export const STALE_DAYS = 7;
/** Menos días no alcanzan para estimar un rendimiento. */
const MIN_WINDOW_DAYS = 14;
const MAX_WINDOW_DAYS = 45;

const { parseDecimal, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "idle-cash";
const parse = (value: string) => parseDecimal(value, PATH);
const fixed = (value: Dec, scale = 2) => toFixedScale(value, scale, PATH);

/** La mejor tasa colocadora que informó IOL para un vencimiento. */
export type RepoRate = {
  readonly currency: CashCurrency;
  readonly days: number;
  readonly dueOn: string;
  /** TNA en %; `null` si IOL no la informó. */
  readonly rate: string | null;
  readonly capturedAt: string;
};

export type IdleTerm = {
  /** El primer día en que se puede colocar. */
  readonly from: string;
  readonly until: string;
  readonly days: number;
};

/** Se coloca hasta las 17 de un día con rueda, y vuelve en el próximo que liquida. */
export function idleTermAt(now: string): IdleTerm {
  const local = new Date(Date.parse(now) - 3 * 3_600_000).toISOString();
  let from = local.slice(0, 10);
  if (local.slice(11, 13) >= "17") from = subtractDays(from, -1);
  while (!hasSession(from)) from = subtractDays(from, -1);
  const until = settlesOnFrom(from);
  return { from, until, days: calendarDaysBetween(from, until) };
}

export type ExitGap =
  | "not_asked"
  | "no_rate"
  | "stale_rate"
  | "rate_not_published"
  | "no_fund"
  | "no_return";

export type IdleExit = {
  readonly kind: "repo" | "fund" | "remunerated";
  /** El fondo; `null` en las otras salidas. */
  readonly name: string | null;
  /** Lo que queda en el plazo, ya sin costos. Negativo si los costos ganan. */
  readonly net: string | null;
  /** Ese neto llevado a un año, sin capitalizar, en %. */
  readonly netAnnual: string | null;
  /** La TNA bruta de la caución. */
  readonly grossAnnual: string | null;
  /** De qué día es el dato. */
  readonly on: string | null;
  readonly gap: ExitGap | null;
};

export type IdleCashRow = {
  readonly holderId: string;
  readonly name: string;
  readonly currency: CashCurrency;
  readonly amount: string;
  readonly readAt: string;
  readonly exits: readonly IdleExit[];
};

/**
 * Lo de hoy que no hace falta después. Los plazos de IOL son tramos y no acumulados:
 * una compra sin liquidar resta en su día, y esa plata no está quieta; una venta que
 * entra mañana todavía no se puede colocar.
 */
export function idleAmount({ available }: IolBalance): string {
  let balance = parse(available.t0);
  let lowest = balance;
  for (const amount of [available.t1, available.t2, available.t3]) {
    balance = balance.plus(parse(amount));
    if (balance.lessThan(lowest)) lowest = balance;
  }
  return fixed(lowest.lessThan(ZERO) ? ZERO : lowest);
}

const exit = (kind: IdleExit["kind"], fields: Partial<IdleExit>): IdleExit => ({
  kind,
  name: null,
  net: null,
  netAnnual: null,
  grossAnnual: null,
  on: null,
  gap: null,
  ...fields,
});

const annual = (net: Dec, amount: Dec, days: number) =>
  fixed(net.dividedBy(amount).times(365).dividedBy(days).times(HUNDRED));

/** Interés menos comisión, derecho de mercado e IVA, en ese plazo. */
function repoInterest(
  amount: string,
  currency: CashCurrency,
  rate: string,
  days: number,
): Dec {
  const base = parse(amount).dividedBy(HUNDRED);
  const years = parse(String(days)).dividedBy(365);
  const costs = parse(REPO_TARIFF.annualCommission[currency])
    .times(years)
    .plus(parse(REPO_TARIFF.marketFeePer90Days).times(days).dividedBy(90))
    .times(parse(REPO_TARIFF.vat).dividedBy(HUNDRED).plus(1));
  return base.times(parse(rate).times(years).minus(costs));
}

export const repoNet = (...args: Parameters<typeof repoInterest>) =>
  fixed(repoInterest(...args));

function repoExit(
  amount: string,
  currency: CashCurrency,
  term: IdleTerm,
  rates: readonly RepoRate[],
  today: string,
): IdleExit {
  // La de este vencimiento si se leyó; si no, la última que hubo.
  const known = rates
    .filter((row) => row.currency === currency && row.rate !== null)
    .sort(
      (a, b) =>
        Number(b.dueOn === term.until) - Number(a.dueOn === term.until) ||
        b.capturedAt.localeCompare(a.capturedAt),
    )[0];
  if (known === undefined) {
    // Sin ninguna lectura no se sabe: se pide sólo con la rueda abierta.
    return exit("repo", {
      gap: rates.some((row) => row.currency === currency)
        ? "no_rate"
        : "not_asked",
    });
  }
  const on = localDay(known.capturedAt);
  if (calendarDaysBetween(on, today) > STALE_DAYS) {
    return exit("repo", { gap: "stale_rate", on });
  }
  const net = repoInterest(amount, currency, known.rate!, term.days);
  return exit("repo", {
    net: fixed(net),
    // Sobre el neto sin redondear: en montos chicos el centavo es todo.
    netAnnual: annual(net, parse(amount), term.days),
    grossAnnual: known.rate,
    on,
  });
}

const localDay = (instant: string) =>
  new Date(Date.parse(instant) - 3 * 3_600_000).toISOString().slice(0, 10);

export type FundReturn = {
  /** % por año, capitalizando el rendimiento de la ventana. */
  readonly annual: string;
  readonly from: string;
  readonly on: string;
};
export type FundReading = {
  readonly fund: FundQuote;
  /** `null` si todavía no hay una ventana de dos semanas. */
  readonly result: FundReturn | null;
};

type Growth = { factor: number; from: string; on: string };

/**
 * Cuánto creció la cuotaparte en su última ventana: la que publica CAFCI desde el
 * cierre del mes anterior o, si es corta o falta, dos lecturas guardadas.
 */
function growthOf(history: readonly FundQuote[]): Growth | null {
  const latest = history.at(-1)!;
  const long = (from: string, on: string) => {
    const days = calendarDaysBetween(from, on);
    return days >= MIN_WINDOW_DAYS && days <= MAX_WINDOW_DAYS;
  };
  for (const row of [...history].reverse()) {
    if (
      row.monthChange !== null &&
      calendarDaysBetween(row.on, latest.on) <= STALE_DAYS &&
      long(row.monthFrom!, row.on)
    ) {
      return {
        factor: 1 + Number(row.monthChange) / 100,
        from: row.monthFrom!,
        on: row.on,
      };
    }
  }
  const base = history.find((row) => long(row.on, latest.on));
  return base === undefined
    ? null
    : {
        factor: Number(latest.shareValue) / Number(base.shareValue),
        from: base.on,
        on: latest.on,
      };
}

/** Un rendimiento pasado llevado a `days`; es una estimación, no un importe. */
const over = ({ factor, from, on }: Growth, days: number) =>
  factor ** (days / calendarDaysBetween(from, on)) - 1;

type Fund = FundReading & { readonly growth: Growth | null };

function fundsOf(quotes: readonly FundQuote[], today: string): readonly Fund[] {
  const byCode = Map.groupBy(quotes, ({ code }) => code);
  return [...byCode.values()].flatMap((rows) => {
    const history = [...rows].sort((a, b) => a.on.localeCompare(b.on));
    const fund = history.at(-1)!;
    if (calendarDaysBetween(fund.on, today) > STALE_DAYS) return [];
    const growth = growthOf(history);
    return {
      fund,
      growth,
      result:
        growth === null
          ? null
          : {
              annual: (over(growth, 365) * 100).toFixed(2),
              from: growth.from,
              on: growth.on,
            },
    };
  });
}

/** De mayor a menor rendimiento; lo que no se puede medir, al final. */
const byReturn = (a: Fund, b: Fund) =>
  Number(b.result?.annual ?? -Infinity) -
    Number(a.result?.annual ?? -Infinity) ||
  a.fund.name.localeCompare(b.fund.name);

/** Sólo mercado de dinero con rescate en el día: lo demás puede bajar o tardar. */
const isLiquid = ({ fund }: Fund) =>
  fund.kind === "money_market" &&
  fund.redemptionDays === 0 &&
  Number(fund.tradingCost) === 0;

function fundExit(
  amount: string,
  currency: CashCurrency,
  term: IdleTerm,
  funds: readonly Fund[],
): IdleExit {
  const candidates = funds
    .filter(isLiquid)
    .filter(
      ({ fund }) =>
        fund.currency === currency &&
        parse(fund.minimum ?? "0").lessThanOrEqualTo(parse(amount)),
    )
    .sort(byReturn);
  const best = candidates[0];
  if (best === undefined) return exit("fund", { gap: "no_fund" });
  const { fund, growth } = best;
  if (growth === null) {
    return exit("fund", { name: fund.name, on: fund.on, gap: "no_return" });
  }
  const net = parse(amount).times(parse(over(growth, term.days).toFixed(12)));
  return exit("fund", {
    name: fund.name,
    net: fixed(net),
    netAnnual: annual(net, parse(amount), term.days),
    on: growth.on,
  });
}

export type IdleCash = {
  readonly term: IdleTerm;
  /** Ordenadas por cuenta y moneda; vacía si ninguna llega al mínimo. */
  readonly rows: readonly IdleCashRow[];
  /** Para la reserva en dólares: todos los que ofrece IOL, con lo que son. */
  readonly dollarFunds: readonly FundReading[];
};

export function idleCash(input: {
  readonly accounts: readonly {
    readonly holderId: string;
    readonly name: string;
    readonly balances: IolBalances | null;
    readonly readAt: string | null;
  }[];
  readonly rates: readonly RepoRate[];
  readonly funds: readonly FundQuote[];
  readonly now: string;
}): IdleCash {
  const today = localDay(input.now);
  const term = idleTermAt(input.now);
  const funds = fundsOf(input.funds, today);
  const rows = input.accounts.flatMap(
    ({ holderId, name, balances, readAt }) => {
      if (balances === null || readAt === null) return [];
      return (["ARS", "USD"] as const).flatMap((currency): IdleCashRow[] => {
        const amount = idleAmount(
          currency === "ARS" ? balances.ars : balances.usd,
        );
        if (parse(amount).lessThan(parse(IDLE_FLOOR[currency]))) return [];
        return [
          {
            holderId,
            name,
            currency,
            amount,
            readAt,
            exits: [
              repoExit(amount, currency, term, input.rates, today),
              fundExit(amount, currency, term, funds),
              // El tarifario la nombra, en dólares y sin decir cuánto paga.
              ...(currency === "USD"
                ? [exit("remunerated", { gap: "rate_not_published" })]
                : []),
            ],
          },
        ];
      });
    },
  );
  return {
    term,
    rows,
    dollarFunds: funds
      .filter(({ fund }) => fund.currency === "USD")
      .sort(byReturn)
      .map(({ fund, result }) => ({ fund, result })),
  };
}
