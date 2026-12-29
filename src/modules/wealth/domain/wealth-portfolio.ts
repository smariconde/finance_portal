import {
  createDecimalOperations,
  HUNDRED,
  sum,
  ZERO,
  type Dec,
} from "@/modules/numeric/domain/decimal-policy";

import type {
  IolBalances,
  IolPerformance,
  IolPosition,
  IolTerms,
} from "./iol-account";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import {
  assetClassOf,
  exposureOf,
  isFixedIncome,
  issueSymbolOf,
  localSectorOf,
  type AssetClass,
  type Exposure,
} from "./wealth-instrument";

/**
 * Las cuentas leídas como una sola cartera (`wealth-portfolio-1.1.0`, ADR 0093).
 *
 * IOL valúa las posiciones en pesos; el dólar es el MEP que informa IOL en su
 * último cierre, con su fecha, y es el mismo para todas las cuentas. Una misma
 * emisión en dos cuentas es una fila. Cada tenencia conserva a su titular: la
 * consolidación es económica.
 */
export const WEALTH_PORTFOLIO_VERSION = "wealth-portfolio-1.1.0";
/** Lo que se tolera entre nuestra suma y la de IOL. */
export const RECONCILIATION_TOLERANCE_ARS = "0.01";

const { parseDecimal, divide, formatDecimal, toFixedScale } =
  createDecimalOperations((code, message) => new Error(`${code}: ${message}`));
const PATH = "wealth-portfolio";
const parse = (value: string) => parseDecimal(value, PATH);
const cents = (value: Dec) => toFixedScale(value, 2, PATH);

/** El valor de cada tenencia, si la fuente lo publica: IOL no, Balanz sí. */
export type ValuedPosition = IolPosition & { readonly valueArs?: string };

/** La foto de una cuenta: una por titular y día. */
export type AccountSnapshot = {
  readonly on: string;
  readonly capturedAt: string;
  readonly balances: IolBalances;
  readonly positions: readonly ValuedPosition[];
  readonly reportedPositionsArs: string;
  readonly performance: IolPerformance;
};
export type MepRate = { readonly value: string; readonly on: string };

export type PortfolioAccount = {
  readonly holderId: string;
  readonly name: string;
  readonly snapshot: AccountSnapshot | null;
};

export type AccountCheck = {
  readonly status: "matches" | "differs" | "not_available";
  /** Lo nuestro menos lo de IOL, en pesos. */
  readonly differenceArs: string | null;
};

export type AccountReading = {
  readonly holderId: string;
  readonly name: string;
  readonly capturedAt: string | null;
  readonly totalArs: string | null;
  readonly totalUsd: string | null;
  readonly cashArs: string | null;
  readonly cashUsd: string | null;
  /** Posiciones contra el total que IOL publica para ellas. */
  readonly positionsCheck: AccountCheck;
  /** Posiciones y saldos contra el patrimonio de IOL en el día. */
  readonly equityCheck: AccountCheck;
};

/**
 * Cuánto vale de más o de menos que lo que costó, en pesos y según el costo que
 * informa IOL. No es el rendimiento: no descuenta la suba del dólar ni suma lo
 * cobrado (`F16-09`).
 */
export type HoldingResult = {
  readonly amountArs: string;
  readonly percent: string;
};

export type HoldingPart = {
  readonly holderId: string;
  readonly name: string;
  readonly quantity: string;
  readonly valueArs: string;
  readonly result: HoldingResult | null;
  readonly species: readonly string[];
};

export type Holding = {
  readonly symbol: string;
  readonly name: string;
  readonly assetClass: AssetClass;
  /** Cómo lo llama IOL, para lo que quedó sin clasificar. */
  readonly sourceType: string;
  readonly exposure: Exposure;
  readonly sector: string | null;
  readonly issuer: string | null;
  readonly maturityDate: string | null;
  readonly quantity: string;
  readonly valueArs: string;
  readonly valueUsd: string | null;
  readonly weightPercent: string | null;
  /** `null` si a alguna de sus compras le falta el costo. */
  readonly result: HoldingResult | null;
  readonly parts: readonly HoldingPart[];
};

export type CutKey = "class" | "currency" | "sector" | "issuer";
export type CutSlice = {
  /** `cash` y `unclassified` son propios del corte; el resto es la clave. */
  readonly key: string;
  readonly valueArs: string;
  readonly valueUsd: string | null;
  readonly percent: string;
};

export type WealthPortfolio = {
  readonly rate: MepRate | null;
  /** Hay un titular sin ninguna lectura: el total no es toda la cartera. */
  readonly partial: boolean;
  readonly missing: readonly string[];
  readonly totalArs: string | null;
  readonly totalUsd: string | null;
  readonly cash: {
    readonly ars: string;
    readonly usd: string;
    readonly totalArs: string | null;
    readonly totalUsd: string | null;
    readonly percent: string | null;
  };
  readonly accounts: readonly AccountReading[];
  readonly holdings: readonly Holding[];
  /** De todas las tenencias juntas; `withoutCost` dice cuáles no entran. */
  readonly result: {
    readonly total: HoldingResult | null;
    readonly withoutCost: readonly string[];
  };
  readonly cuts: Readonly<Record<CutKey, readonly CutSlice[]>>;
};

/** Lo que IOL liquida en cada plazo; medido: son tramos, no acumulados. */
const total = (terms: IolTerms): Dec =>
  sum([terms.t0, terms.t1, terms.t2, terms.t3].map(parse));

/**
 * El precio de renta fija es por cada 100 nominales y `lot_size` lo dice. IOL no
 * publica el valor de cada tenencia: se calcula, y si la suma no da su total se
 * prueba con costo más resultado, que IOL sí calcula por tenencia.
 */
function valuesOf(snapshot: AccountSnapshot): {
  readonly values: readonly Dec[];
  readonly difference: Dec;
} {
  const reported = parse(snapshot.reportedPositionsArs);
  const published = snapshot.positions.flatMap((row) =>
    row.valueArs === undefined ? [] : [parse(row.valueArs)],
  );
  if (published.length > 0 && published.length === snapshot.positions.length)
    return { values: published, difference: sum(published).minus(reported) };
  const byPrice = snapshot.positions.map((row) => {
    const lot = parse(row.lotSize);
    return divide(
      parse(row.quantity).times(parse(row.price)),
      lot.greaterThan(ZERO) ? lot : parse("1"),
      PATH,
    );
  });
  const priceGap = sum(byPrice).minus(reported);
  if (within(priceGap)) return { values: byPrice, difference: priceGap };
  const byCost = snapshot.positions.map((row) =>
    parse(row.totalCost).plus(parse(row.unrealizedPl)),
  );
  const costGap = sum(byCost).minus(reported);
  return costGap.abs().lessThan(priceGap.abs())
    ? { values: byCost, difference: costGap }
    : { values: byPrice, difference: priceGap };
}

const within = (gap: Dec) =>
  gap.abs().lessThanOrEqualTo(parse(RECONCILIATION_TOLERANCE_ARS));
const check = (gap: Dec | null): AccountCheck =>
  gap === null
    ? { status: "not_available", differenceArs: null }
    : {
        status: within(gap) ? "matches" : "differs",
        differenceArs: cents(gap),
      };

type ValuedRow = { readonly position: IolPosition; readonly value: Dec };

/** Sin costo —un título que entró por transferencia— no hay contra qué comparar. */
function resultOf(rows: readonly ValuedRow[]): HoldingResult | null {
  const costs = rows.map((row) => parse(row.position.totalCost));
  if (costs.length === 0 || costs.some((cost) => !cost.greaterThan(ZERO))) {
    return null;
  }
  const cost = sum(costs);
  const amount = sum(rows.map((row) => row.value)).minus(cost);
  return {
    amountArs: cents(amount),
    percent: toFixedScale(divide(amount, cost, PATH).times(HUNDRED), 2, PATH),
  };
}

export function buildWealthPortfolio(input: {
  readonly accounts: readonly PortfolioAccount[];
  readonly sheets: ReadonlyMap<string, IolInstrumentSheet>;
  readonly rate: MepRate | null;
  /** Sector de la empresa de un CEDEAR, de la base de análisis si respondió. */
  readonly companySectors?: ReadonlyMap<string, string>;
}): WealthPortfolio {
  const rate =
    input.rate !== null && parse(input.rate.value).greaterThan(ZERO)
      ? input.rate
      : null;
  const mep = rate === null ? null : parse(rate.value);
  const toUsd = (ars: Dec) =>
    mep === null ? null : cents(divide(ars, mep, PATH));

  let cashArs = ZERO;
  let cashUsd = ZERO;
  let positionsArs = ZERO;
  const accounts: AccountReading[] = [];
  type Group = {
    readonly rows: {
      readonly holder: PortfolioAccount;
      readonly position: IolPosition;
      readonly value: Dec;
    }[];
  };
  const groups = new Map<string, Group>();

  for (const account of input.accounts) {
    const { snapshot } = account;
    if (snapshot === null) {
      accounts.push({
        holderId: account.holderId,
        name: account.name,
        capturedAt: null,
        totalArs: null,
        totalUsd: null,
        cashArs: null,
        cashUsd: null,
        positionsCheck: check(null),
        equityCheck: check(null),
      });
      continue;
    }

    const { values, difference } = valuesOf(snapshot);
    const ars = total(snapshot.balances.ars.totals);
    const usd = total(snapshot.balances.usd.totals);
    const invested = sum(values);
    // Sin tipo de cambio, una cuenta con dólares no tiene total en pesos.
    const usdInArs = usd.isZero() ? ZERO : mep === null ? null : usd.times(mep);
    const accountTotal =
      usdInArs === null ? null : invested.plus(ars).plus(usdInArs);
    cashArs = cashArs.plus(ars);
    cashUsd = cashUsd.plus(usd);
    positionsArs = positionsArs.plus(invested);

    accounts.push({
      holderId: account.holderId,
      name: account.name,
      capturedAt: snapshot.capturedAt,
      totalArs: accountTotal === null ? null : cents(accountTotal),
      totalUsd: accountTotal === null ? null : toUsd(accountTotal),
      cashArs: cents(ars),
      cashUsd: cents(usd),
      positionsCheck: check(difference),
      equityCheck: check(equityGap(snapshot.performance, accountTotal, mep)),
    });

    snapshot.positions.forEach((position, index) => {
      const key = `${assetClassOf(position)}:${issueSymbolOf(position)}`;
      const group = groups.get(key) ?? { rows: [] };
      group.rows.push({ holder: account, position, value: values[index]! });
      groups.set(key, group);
    });
  }

  const usdCashInArs = cashUsd.isZero()
    ? ZERO
    : mep === null
      ? null
      : cashUsd.times(mep);
  const totalCash = usdCashInArs === null ? null : cashArs.plus(usdCashInArs);
  const totalArs = totalCash === null ? null : positionsArs.plus(totalCash);
  const percentOf = (value: Dec) =>
    totalArs === null || !totalArs.greaterThan(ZERO)
      ? null
      : toFixedScale(divide(value, totalArs, PATH).times(HUNDRED), 1, PATH);

  const valued = [...groups.values()].map(({ rows }) => {
    const first = rows[0]!.position;
    const symbol = issueSymbolOf(first);
    const assetClass = assetClassOf(first);
    const sheet = input.sheets.get(symbol) ?? null;
    const value = sum(rows.map((row) => row.value));
    const parts = new Map<string, (typeof rows)[number][]>();
    for (const row of rows) {
      const list = parts.get(row.holder.holderId) ?? [];
      list.push(row);
      parts.set(row.holder.holderId, list);
    }
    const holding: Holding = {
      symbol,
      name: first.name,
      assetClass,
      sourceType: first.type,
      exposure: exposureOf(assetClass, first.currency, sheet),
      sector: isFixedIncome(assetClass)
        ? localSectorOf(sheet?.sector ?? null)
        : assetClass === "cedear"
          ? (input.companySectors?.get(symbol) ?? null)
          : null,
      issuer: isFixedIncome(assetClass)
        ? (sheet?.issuer ?? null)
        : assetClass === "cedear" || assetClass === "stock"
          ? first.name
          : null,
      maturityDate: first.maturityDate ?? sheet?.maturityDate ?? null,
      quantity: quantityOf(rows),
      valueArs: cents(value),
      valueUsd: toUsd(value),
      weightPercent: percentOf(value),
      result: resultOf(rows),
      parts: [...parts.values()].map((list) => ({
        holderId: list[0]!.holder.holderId,
        name: list[0]!.holder.name,
        quantity: quantityOf(list),
        valueArs: cents(sum(list.map((row) => row.value))),
        result: resultOf(list),
        species: [...new Set(list.map((row) => row.position.symbol))].sort(),
      })),
    };
    return { holding, value, rows };
  });
  valued.sort(
    (a, b) =>
      b.value.comparedTo(a.value) ||
      a.holding.symbol.localeCompare(b.holding.symbol),
  );

  const cut = (keyOf: (holding: Holding) => string | null): CutSlice[] => {
    const slices = new Map<string, Dec>();
    const add = (key: string, value: Dec) => {
      if (value.isZero()) return;
      slices.set(key, (slices.get(key) ?? ZERO).plus(value));
    };
    for (const { holding, value } of valued) {
      add(keyOf(holding) ?? "unclassified", value);
    }
    if (totalCash !== null) add("cash", totalCash);
    if (totalArs === null || !totalArs.greaterThan(ZERO)) return [];
    return [...slices]
      .sort(([a, x], [b, y]) => y.comparedTo(x) || a.localeCompare(b))
      .map(([key, value]) => ({
        key,
        valueArs: cents(value),
        valueUsd: toUsd(value),
        percent: percentOf(value)!,
      }));
  };

  const read = accounts.filter((account) => account.capturedAt !== null);
  const missing = accounts
    .filter((account) => account.capturedAt === null)
    .map((account) => account.name);

  return {
    rate,
    partial: missing.length > 0,
    missing,
    totalArs: read.length === 0 || totalArs === null ? null : cents(totalArs),
    totalUsd: read.length === 0 || totalArs === null ? null : toUsd(totalArs),
    cash: {
      ars: cents(cashArs),
      usd: cents(cashUsd),
      totalArs: totalCash === null ? null : cents(totalCash),
      totalUsd: totalCash === null ? null : toUsd(totalCash),
      percent: totalCash === null ? null : percentOf(totalCash),
    },
    accounts,
    holdings: valued.map(({ holding }) => holding),
    result: {
      total: resultOf(
        valued.flatMap(({ holding, rows }) =>
          holding.result === null ? [] : rows,
        ),
      ),
      withoutCost: valued.flatMap(({ holding }) =>
        holding.result === null ? [holding.symbol] : [],
      ),
    },
    cuts: {
      class: cut((holding) => holding.assetClass),
      currency: cut((holding) => holding.exposure),
      sector: cut((holding) =>
        holding.assetClass === "cedear_etf" || holding.assetClass === "fund"
          ? "diversified"
          : holding.sector,
      ),
      issuer: cut((holding) =>
        holding.assetClass === "cedear_etf" || holding.assetClass === "fund"
          ? holding.name
          : holding.issuer,
      ),
    },
  };
}

function quantityOf(rows: readonly { readonly position: IolPosition }[]) {
  return formatDecimal(
    sum(rows.map((row) => parse(row.position.quantity))),
    PATH,
  );
}

/** IOL: patrimonio = cierre de ayer + resultado + depósitos − retiros de hoy. */
function equityGap(
  performance: IolPerformance,
  accountTotal: Dec | null,
  mep: Dec | null,
): Dec | null {
  if (performance === null || accountTotal === null) return null;
  const flow = ({ ars, usd }: { ars: string; usd: string }): Dec | null => {
    const dollars = parse(usd);
    if (dollars.isZero()) return parse(ars);
    return mep === null ? null : parse(ars).plus(dollars.times(mep));
  };
  const deposits = flow(performance.deposits);
  const withdrawals = flow(performance.withdrawals);
  if (deposits === null || withdrawals === null) return null;
  return accountTotal.minus(
    parse(performance.baseValue)
      .plus(parse(performance.profitLoss))
      .plus(deposits)
      .minus(withdrawals),
  );
}

/** El MEP más reciente que informó cualquiera de las cuentas. */
export function latestMepRate(
  rates: readonly (MepRate | null)[],
): MepRate | null {
  return rates.reduce<MepRate | null>(
    (latest, rate) =>
      rate !== null &&
      parse(rate.value).greaterThan(ZERO) &&
      (latest === null || rate.on > latest.on)
        ? rate
        : latest,
    null,
  );
}
