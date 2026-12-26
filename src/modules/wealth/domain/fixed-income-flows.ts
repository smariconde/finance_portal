import {
  createDecimalOperations,
  HUNDRED,
  sum,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import {
  bondPayments,
  type BondPaymentsGap,
  type PaymentCertainty,
} from "./bond-payments";
import { settlesOnFrom } from "./byma-settlement";
import { cashReuse, isCancelled, type CashReuse } from "./cash-reuse";
import {
  heldBefore,
  type HoldingHistory,
  type HoldingSpan,
} from "./holding-history";
import type { IndexBook } from "./index-book";
import type { IolPosition } from "./iol-account";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import type { IolMovement } from "./iol-movements";
import {
  assetClassOf,
  isFixedIncome,
  issueSymbolOf,
  localSectorOf,
} from "./wealth-instrument";
import type { MepRate } from "./wealth-portfolio";

/**
 * Lo que las tenencias van a pagar y lo que ya se cobró
 * (`fixed-income-flows-1.0.0`, `F16-07`).
 *
 * Un pago pasado le toca a lo que había en la última foto anterior a su fecha. Se
 * busca su cobro entre las operaciones de IOL y queda:
 *
 * - `expected`: todavía no venció, o está dentro de los días que tarda en acreditarse;
 * - `collected`: se acreditó; `partial`, si vino menos de nueve décimos;
 * - `late`: pasó ese plazo, los movimientos se leyeron después y no está;
 * - `unverified`: no hay con qué afirmarlo —faltan movimientos o se operó esa
 *   emisión entre la foto y el pago—.
 *
 * Un dividendo aparece sólo cuando se cobró: nadie lo prometió.
 */
export const FIXED_INCOME_FLOWS_VERSION = "fixed-income-flows-1.0.0";

/** Hasta dónde se mira para atrás. */
export const FLOW_HISTORY_DAYS = 120;
/**
 * Días hábiles que se espera un pago antes de llamarlo demorado. Es un supuesto:
 * el agente de pago, la Caja de Valores e IOL no publican un plazo.
 */
export const PAYMENT_GRACE_DAYS = 3;
const EARLY_DAYS = 3;
const LATEST_DAYS = 30;
const COLLECTED_SHARE = "0.9";
/** Trimestres del gráfico; lo que sigue se suma aparte. */
export const FLOW_QUARTERS = 20;
export const FLOW_MONTHS = 12;

const { parseDecimal, divide, toFixedScale } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "fixed-income-flows";
const parse = (value: string) => parseDecimal(value, PATH);
const cents = (value: Dec) => toFixedScale(value, 2, PATH);

export type PaymentState =
  "expected" | "late" | "collected" | "partial" | "unverified";
export type Collected = {
  readonly on: string;
  readonly currency: string;
  readonly amount: string;
};
export type FlowPayment = {
  readonly key: string;
  readonly holderId: string;
  readonly holder: string;
  readonly symbol: string;
  readonly issuer: string | null;
  readonly sector: string | null;
  /** La fecha de la emisión. */
  readonly on: string;
  /** El primer día hábil desde esa fecha: ahí se acredita. */
  readonly paysOn: string;
  readonly currency: "USD" | "ARS";
  readonly certainty: PaymentCertainty;
  readonly pays: "interest" | "amortization" | "both";
  /** `null` si falta el índice. */
  readonly interest: string | null;
  readonly amortization: string | null;
  readonly state: PaymentState;
  readonly collected: Collected | null;
  readonly reuse: CashReuse | null;
};
/** Un cobro que no responde a un pago prometido: un dividendo, por ejemplo. */
export type LooseCollection = Collected & {
  readonly key: string;
  readonly holderId: string;
  readonly holder: string;
  readonly symbol: string;
  readonly kind: CollectionKind;
  readonly reuse: CashReuse | null;
};
export type CollectionKind = "interest" | "amortization" | "dividend";

export type FlowAmounts = {
  readonly interest: string;
  readonly amortization: string;
};
/** Lo que falta cobrar en un período, en dólares. */
export type FlowBucket = {
  /** `2027-T1` o `2027-01`. */
  readonly key: string;
  readonly contractual: FlowAmounts;
  /** Depende de un índice o del dólar de ese día. */
  readonly estimated: FlowAmounts;
};
export type FixedIncomeFlows = {
  readonly on: string;
  /** Los vencidos primero, por fecha. */
  readonly payments: readonly FlowPayment[];
  readonly loose: readonly LooseCollection[];
  readonly quarters: readonly FlowBucket[];
  /** Después del último trimestre; `null` si no queda nada. */
  readonly beyond: FlowBucket | null;
  readonly months: readonly FlowBucket[];
  /** Tenencias de hoy de las que no se sabe qué pagan. */
  readonly withoutPayments: readonly {
    readonly symbol: string;
    readonly gap: BondPaymentsGap;
  }[];
  /** Con fecha y sin importe: falta el índice. */
  readonly withoutAmount: readonly string[];
};

export type FlowAccount = {
  readonly holderId: string;
  readonly name: string;
  readonly positions: readonly IolPosition[];
  readonly history: HoldingHistory;
  readonly movements: readonly IolMovement[];
  /** Hasta qué día se leyeron los movimientos. */
  readonly checkedThrough: string | null;
  readonly cash: { readonly ars: string; readonly usd: string };
};

/** El nombre en castellano es el del MCP; el inglés, el de la API. */
export function collectionKind(row: IolMovement): CollectionKind | null {
  if (row.kind !== "operation" || row.symbol === null || row.amount === null) {
    return null;
  }
  if (isCancelled(row) || row.amount.startsWith("-")) return null;
  const type = row.type
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]+/gu, "_");
  if (/^(?:pago_de_renta|rent_payment)/u.test(type)) return "interest";
  if (/^(?:pago_de_amortizacion|amortization_payment)/u.test(type)) {
    return "amortization";
  }
  return /^(?:pago_de_dividendo|dividend_payment)/u.test(type)
    ? "dividend"
    : null;
}

type Issue = {
  readonly symbol: string;
  readonly species: ReadonlySet<string>;
  readonly quantity: Dec;
};
/** Las emisiones de renta fija de un conjunto de filas, sumando sus especies. */
function issuesOf(rows: readonly (IolPosition | HoldingSpan)[]): Issue[] {
  const issues = new Map<
    string,
    { symbol: string; species: Set<string>; quantity: Dec }
  >();
  for (const row of rows) {
    const assetClass = assetClassOf(row);
    if (!isFixedIncome(assetClass)) continue;
    const symbol = issueSymbolOf(row);
    const issue = issues.get(symbol) ?? {
      symbol,
      // La operación puede nombrar cualquiera de las tres especies.
      species: new Set(
        assetClass === "corporate_bond"
          ? [symbol, `${symbol.slice(0, -1)}D`, `${symbol.slice(0, -1)}C`]
          : [symbol, `${symbol}D`, `${symbol}C`],
      ),
      quantity: ZERO,
    };
    issue.species.add(row.symbol);
    issue.quantity = issue.quantity.plus(parse(row.quantity));
    issues.set(symbol, issue);
  }
  return [...issues.values()].filter(({ quantity }) =>
    quantity.greaterThan(ZERO),
  );
}

/** El último día que un pago puede tardar sin estar demorado. */
function graceEnd(paysOn: string): string {
  let date = paysOn;
  for (let left = PAYMENT_GRACE_DAYS; left > 0; left -= 1) {
    date = settlesOnFrom(date);
  }
  return date;
}

export function buildFixedIncomeFlows(input: {
  readonly accounts: readonly FlowAccount[];
  readonly sheets: ReadonlyMap<string, IolInstrumentSheet | null>;
  readonly book: IndexBook | null;
  readonly rate: MepRate | null;
  readonly on: string;
}): FixedIncomeFlows {
  const { on, sheets, book } = input;
  const since = subtractDays(on, FLOW_HISTORY_DAYS);
  const gaps = new Map<string, BondPaymentsGap>();
  const payments: FlowPayment[] = [];
  const loose: LooseCollection[] = [];

  const paymentsOf = (symbol: string, after: string) => {
    const sheet = sheets.get(symbol);
    return sheet
      ? bondPayments({ sheet, after, today: on, book })
      : ({ ok: false, gap: "no_sheet" } as const);
  };

  for (const account of input.accounts) {
    const collections = account.movements.flatMap((row) => {
      const kind = collectionKind(row);
      return kind === null || row.on < since ? [] : [{ row, kind }];
    });
    const taken = new Set<IolMovement>();
    const read: { payment: FlowPayment; rows: IolMovement[] }[] = [];

    const add = (
      issue: Issue,
      dates: { readonly from: string; readonly until: string | null },
      photo: string | null,
    ) => {
      const result = paymentsOf(issue.symbol, subtractDays(dates.from, 1));
      if (!result.ok) return result.gap;
      const sheet = sheets.get(issue.symbol)!;
      const units = divide(issue.quantity, HUNDRED, PATH);
      const amount = (value: number | null) =>
        value === null ? null : units.times(parse(value.toFixed(8)));
      const rows = result.payments.filter(
        (row) =>
          row.on >= dates.from &&
          (dates.until === null || row.on <= dates.until),
      );
      rows.forEach((row) => {
        const interest = amount(row.interest);
        const amortization = amount(row.amortization);
        const paysOn = settlesOnFrom(subtractDays(row.on, 1));
        const following = result.payments[result.payments.indexOf(row) + 1]?.on;
        const latest = subtractDays(row.on, -LATEST_DAYS);
        const found = collections
          .filter(
            ({ row: movement, kind }) =>
              kind !== "dividend" &&
              !taken.has(movement) &&
              issue.species.has(movement.symbol!) &&
              movement.on >= subtractDays(row.on, EARLY_DAYS) &&
              movement.on <= latest &&
              (following === undefined ||
                movement.on < subtractDays(following, EARLY_DAYS)),
          )
          .map(({ row: movement }) => movement);
        for (const movement of found) taken.add(movement);

        const currencies = [...new Set(found.map(({ currency }) => currency))];
        const total = sum(found.map((movement) => parse(movement.amount!)));
        const collected: Collected | null =
          found.length === 0
            ? null
            : {
                on: found
                  .map((movement) => movement.on)
                  .sort()
                  .at(-1)!,
                currency: currencies.join(" y "),
                amount: cents(total),
              };
        const promised =
          interest === null || amortization === null
            ? null
            : interest.plus(amortization);
        const deadline = graceEnd(paysOn);
        const traded =
          photo !== null &&
          account.movements.some(
            (movement) =>
              movement.kind === "operation" &&
              collectionKind(movement) === null &&
              !isCancelled(movement) &&
              movement.symbol !== null &&
              issue.species.has(movement.symbol) &&
              movement.on >= photo &&
              movement.on < row.on,
          );
        const state: PaymentState =
          collected !== null
            ? promised !== null &&
              currencies.length === 1 &&
              currencies[0] === result.currency &&
              !traded &&
              total.lessThan(promised.times(parse(COLLECTED_SHARE)))
              ? "partial"
              : "collected"
            : on <= deadline
              ? "expected"
              : traded ||
                  account.checkedThrough === null ||
                  account.checkedThrough <= deadline
                ? "unverified"
                : "late";
        read.push({
          rows: found,
          payment: {
            key: `${account.holderId}:${issue.symbol}:${row.on}`,
            holderId: account.holderId,
            holder: account.name,
            symbol: issue.symbol,
            issuer: sheet.issuer,
            sector: localSectorOf(sheet.sector),
            on: row.on,
            paysOn,
            currency: result.currency,
            certainty: result.certainty,
            pays:
              row.amortization === 0
                ? "interest"
                : row.interest === 0
                  ? "amortization"
                  : "both",
            interest: interest === null ? null : cents(interest),
            amortization: amortization === null ? null : cents(amortization),
            state,
            collected,
            reuse: null,
          },
        });
      });
      return null;
    };

    // Lo pasado, con lo que había en cada fecha; lo que viene, con lo de hoy.
    const past = new Set(
      issuesOf(account.history.spans).flatMap(({ symbol }) => {
        const result = paymentsOf(symbol, subtractDays(since, 1));
        return result.ok
          ? result.payments.flatMap((row) => (row.on < on ? [row.on] : []))
          : [];
      }),
    );
    for (const date of [...past].sort()) {
      const held = heldBefore(account.history, date);
      if (held === null) continue;
      for (const issue of issuesOf(held.spans)) {
        add(issue, { from: date, until: date }, held.on);
      }
    }
    for (const issue of issuesOf(account.positions)) {
      const gap = add(issue, { from: on, until: null }, null);
      if (gap !== null) gaps.set(issue.symbol, gap);
    }

    const rest = collections.filter(({ row }) => !taken.has(row));
    const cashOf = (currency: string) =>
      currency === "ARS"
        ? account.cash.ars
        : currency === "USD"
          ? account.cash.usd
          : "0";
    const credits = [
      ...read.flatMap(({ payment, rows }) =>
        rows.map((row) => ({ key: payment.key, row })),
      ),
      ...rest.map(({ row }) => ({ key: row.externalId, row })),
    ];
    const reuse = new Map<string, CashReuse>();
    for (const currency of new Set(credits.map(({ row }) => row.currency))) {
      const own = credits.filter(({ row }) => row.currency === currency);
      for (const [index, value] of cashReuse({
        collections: own.map(({ row }, position) => ({
          key: String(position),
          on: row.on,
          amount: row.amount!,
        })),
        movements: account.movements,
        currency,
        balance: cashOf(currency),
      })) {
        const { key } = own[Number(index)]!;
        const before = reuse.get(key);
        reuse.set(key, before === undefined ? value : added(before, value));
      }
    }
    payments.push(
      ...read.map(({ payment, rows }) => ({
        ...payment,
        // Dos monedas no se suman.
        reuse:
          new Set(rows.map(({ currency }) => currency)).size === 1
            ? (reuse.get(payment.key) ?? null)
            : null,
      })),
    );
    loose.push(
      ...rest.map(({ row, kind }) => ({
        key: `${account.holderId}:${row.externalId}`,
        holderId: account.holderId,
        holder: account.name,
        symbol: row.symbol!,
        kind,
        on: row.on,
        currency: row.currency,
        amount: cents(parse(row.amount!)),
        reuse: reuse.get(row.externalId) ?? null,
      })),
    );
  }

  payments.sort(
    (a, b) =>
      a.on.localeCompare(b.on) ||
      a.symbol.localeCompare(b.symbol) ||
      a.holder.localeCompare(b.holder),
  );
  loose.sort(
    (a, b) => b.on.localeCompare(a.on) || a.symbol.localeCompare(b.symbol),
  );
  const ahead = payments.filter(
    (row) => row.state === "expected" && row.interest !== null,
  );
  const mep = input.rate === null ? null : parse(input.rate.value);
  const bucket = (key: string, rows: readonly FlowPayment[]): FlowBucket => {
    const total = (
      certainty: PaymentCertainty,
      field: "interest" | "amortization",
    ) =>
      cents(
        sum(
          rows.flatMap((row) => {
            const inUsd = row.currency === "USD";
            // Un importe fijo en pesos no es un importe fijo en dólares.
            const as = inUsd ? row.certainty : "estimated";
            if (as !== certainty) return [];
            const value = parse(row[field]!);
            return inUsd
              ? [value]
              : mep === null
                ? []
                : [divide(value, mep, PATH)];
          }),
        ),
      );
    return {
      key,
      contractual: {
        interest: total("contractual", "interest"),
        amortization: total("contractual", "amortization"),
      },
      estimated: {
        interest: total("estimated", "interest"),
        amortization: total("estimated", "amortization"),
      },
    };
  };
  const last = ahead.at(-1)?.on ?? on;
  const quarters: FlowBucket[] = [];
  for (
    let index = quarterIndex(on);
    index <= quarterIndex(last) && quarters.length < FLOW_QUARTERS;
    index += 1
  ) {
    quarters.push(
      bucket(
        `${Math.floor(index / 4)}-T${(index % 4) + 1}`,
        ahead.filter((row) => quarterIndex(row.on) === index),
      ),
    );
  }
  const later = ahead.filter(
    (row) => quarterIndex(row.on) >= quarterIndex(on) + FLOW_QUARTERS,
  );
  return {
    on,
    payments,
    loose,
    quarters: ahead.length === 0 ? [] : quarters,
    beyond: later.length === 0 ? null : bucket("beyond", later),
    months:
      ahead.length === 0
        ? []
        : Array.from({ length: FLOW_MONTHS }, (_, offset) => {
            const index = monthIndex(on) + offset;
            return bucket(
              `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`,
              ahead.filter((row) => monthIndex(row.on) === index),
            );
          }),
    withoutPayments: [...gaps]
      .map(([symbol, gap]) => ({ symbol, gap }))
      .sort((a, b) => a.symbol.localeCompare(b.symbol)),
    withoutAmount: [
      ...new Set(
        payments.flatMap((row) =>
          row.state === "expected" && row.interest === null ? [row.symbol] : [],
        ),
      ),
    ].sort(),
  };
}

const monthIndex = (date: string) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
const quarterIndex = (date: string) => Math.floor(monthIndex(date) / 3);
const added = (a: CashReuse, b: CashReuse): CashReuse => {
  const plus = (key: keyof CashReuse) =>
    cents(parse(a[key]).plus(parse(b[key])));
  return {
    invested: plus("invested"),
    withdrawn: plus("withdrawn"),
    idle: plus("idle"),
    unexplained: plus("unexplained"),
  };
};
