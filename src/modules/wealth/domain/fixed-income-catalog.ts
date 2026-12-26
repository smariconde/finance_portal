import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import { bondSchedule, type BondScheduleGap } from "./bond-schedule";
import { bondYield, type BondYield } from "./bond-yield";
import { settlesOnFrom } from "./byma-settlement";
import type { IolInstrumentSheet } from "./iol-instrument-sheet";
import type { IolQuote } from "./iol-panel";
import { exposureOf, localSectorOf } from "./wealth-instrument";
import { yieldCurve, type CurvePoint } from "./yield-curve";

/**
 * El catálogo de renta fija (`fixed-income-catalog-1.1.0`, `F16-04`): una fila por
 * emisión con su TIR, en familias que no comparten eje. Entra lo que más opera, no
 * el panel entero (owner, 2026-12-23), más lo que ya se tiene.
 *
 * El precio va en la moneda en que paga: la especie en dólares (`…D`) de una ON o
 * un bono en dólares, la de pesos de una letra. Ordena por TIR sólo lo que se puede
 * comprar a ese precio: con operaciones en las últimas ruedas y las puntas cerca.
 */
export const FIXED_INCOME_CATALOG_VERSION = "fixed-income-catalog-1.1.0";

export const FIXED_INCOME_PANELS = ["notes", "bonds", "bills"] as const;
export type FixedIncomePanel = (typeof FIXED_INCOME_PANELS)[number];

/**
 * Cuántas emisiones de cada panel se siguen, por monto operado. Medido el
 * 2026-12-23: 80 ON son el 98,9 % de lo operado en dólares.
 */
const FOLLOWED: Record<FixedIncomePanel, number> = {
  notes: 80,
  bonds: 40,
  bills: 15,
};
/** Para elegir qué seguir y para decir si algo opera. */
export const ACTIVITY_DAYS = 30;
const RECENT_DAYS = 7;
/** Nueve de cada diez ON que operaron tenían las puntas a menos de 1,75 %. */
export const MAX_SPREAD_PERCENT = 2;
/** Con menos emisiones no hay un «normal» contra el cual comparar. */
const MIN_PEERS = 8;

/**
 * Comisión más derechos de mercado, en porcentaje (`iol-fees-1.0.0`), de la
 * categoría inicial del tarifario de IOL leído el 2026-12-26. Sin IVA: la página
 * no dice si lo cobra en renta fija.
 */
export const IOL_FEES = {
  readOn: "2026-12-26",
  bond: 0.51,
  bill: 0.201,
} as const;

export type StoredQuote = IolQuote & {
  readonly panel: FixedIncomePanel;
  readonly session: string;
  readonly capturedAt: string;
};
/** Lo operado por una especie en las ruedas guardadas de los últimos días. */
export type QuoteActivity = {
  readonly symbol: string;
  readonly panel: FixedIncomePanel;
  readonly amount: number;
  readonly lastTradedOn: string;
};
export type QuoteBoard = {
  /** Las cotizaciones de la última rueda guardada. */
  readonly quotes: readonly StoredQuote[];
  readonly activity: readonly QuoteActivity[];
};

/**
 * La emisión de una especie del panel, o `null` si esa especie no se usa: de una
 * ON se mira la de dólares MEP; de un bono o una letra, la de pesos.
 */
export function issueOfQuote(
  quote: Pick<IolQuote, "symbol" | "currency">,
  panel: FixedIncomePanel,
): string | null {
  const dollars = quote.currency === "USD";
  if (panel !== "notes") return dollars ? null : quote.symbol;
  return dollars && quote.symbol.endsWith("D")
    ? `${quote.symbol.slice(0, -1)}O`
    : null;
}

/** Qué cotización se guarda: con precio o puntas y sin la especie cable. */
export const keepsQuote = (quote: IolQuote) =>
  /^[A-Z0-9]{1,32}$/u.test(quote.symbol) &&
  !(quote.currency === "USD" && quote.symbol.endsWith("C")) &&
  (Number(quote.volume ?? 0) > 0 || quote.bid !== null || quote.ask !== null);

/** Las emisiones que se siguen, por monto operado. */
export function followedIssues(board: QuoteBoard): readonly string[] {
  const currency = new Map(
    board.quotes.map((quote) => [quote.symbol, quote.currency]),
  );
  return FIXED_INCOME_PANELS.flatMap((panel) =>
    board.activity
      .flatMap((row) => {
        const of = currency.get(row.symbol);
        const issue =
          row.panel !== panel || of === undefined
            ? null
            : issueOfQuote({ symbol: row.symbol, currency: of }, panel);
        return issue === null ? [] : [{ issue, amount: row.amount }];
      })
      .sort((a, b) => b.amount - a.amount || a.issue.localeCompare(b.issue))
      .slice(0, FOLLOWED[panel])
      .map(({ issue }) => issue),
  );
}

export const FIXED_INCOME_FAMILIES = [
  "notes_usd",
  "bonds_usd",
  "fixed_ars",
] as const;
export type FixedIncomeFamily = (typeof FIXED_INCOME_FAMILIES)[number];

/**
 * En qué familia va una ficha; `null` si todavía no tiene una: lo que ajusta por
 * CER, por dólar o por una tasa variable.
 */
export function familyOf(sheet: IolInstrumentSheet): FixedIncomeFamily | null {
  if (sheet.couponType === "floating") return null;
  const exposure = exposureOf("government_bond", "", sheet);
  if (exposure === "usd") {
    if (sheet.subtype === "note") return "notes_usd";
    return sheet.subtype === "bond" ? "bonds_usd" : null;
  }
  if (exposure !== "ars" || sheet.subtype === "note") return null;
  if (sheet.subtype === "bill") {
    return Number(sheet.billRate ?? 0) > 0 ? "fixed_ars" : null;
  }
  return sheet.bondType === "hard_dolar" ? "fixed_ars" : null;
}

export type CatalogGap =
  BondScheduleGap | "no_price" | "price_not_positive" | "yield_out_of_bounds";

export type CatalogRow = {
  readonly symbol: string;
  readonly species: string;
  readonly issuer: string | null;
  readonly sector: string | null;
  /** Como la escribe IOL: `local`, `ny`… */
  readonly law: string | null;
  readonly rating: string | null;
  readonly maturityDate: string | null;
  readonly price: string | null;
  /** Operado en esa rueda, o lo que pide quien vende si no operó. */
  readonly priceBasis: "traded" | "ask" | null;
  readonly bid: string | null;
  readonly ask: string | null;
  readonly spreadPercent: number | null;
  /** Monto operado en la última rueda, en la moneda del precio. */
  readonly amount: number;
  readonly lastTradedOn: string | null;
  readonly reading: BondYield | null;
  readonly gap: CatalogGap | null;
  /** Lo que cobra IOL al comprar, en porcentaje del monto. */
  readonly feePercent: number;
  /** IOL carga mal este cupón y el portal lo corrige. */
  readonly couponCorrected: boolean;
  /** Pagos de interés que la ficha saltea y el portal agrega. */
  readonly paymentsFilled: number;
  /** Por qué no compite por TIR. */
  readonly illiquid: "no_recent_trades" | "wide_spread" | "one_sided" | null;
  readonly review:
    "far_above_peers" | "far_below_peers" | "negative_yield" | null;
  /** Puntos de TIR sobre la curva de su grupo; `null` si no se compara. */
  readonly curveGap: number | null;
  readonly held: boolean;
};

export const CURVE_LAWS = ["local", "foreign"] as const;
/** Una curva por grupo comparable; `law` es `null` si la familia va junta. */
export type CatalogCurve = {
  readonly law: (typeof CURVE_LAWS)[number] | null;
  readonly points: readonly CurvePoint[];
};

export type CatalogFamily = {
  readonly family: FixedIncomeFamily;
  /** Primero lo que compite, por TIR; después lo que hay que revisar y el resto. */
  readonly rows: readonly CatalogRow[];
  readonly medianYield: number | null;
  readonly curves: readonly CatalogCurve[];
};

export type FixedIncomeCatalog = {
  readonly session: string;
  readonly settlesOn: string;
  readonly capturedAt: string;
  readonly families: readonly CatalogFamily[];
  /** Seguidas por lo que operan y sin ficha en IOL. */
  readonly withoutSheet: readonly string[];
  /** Su ficha todavía no se pidió. */
  readonly pending: number;
};

/** Compite el que se puede comprar hoy a ese precio y no hay que revisar. */
export const competes = (row: CatalogRow) =>
  row.reading !== null && row.illiquid === null && row.review === null;

function spreadOf(quote: StoredQuote): number | null {
  if (quote.bid === null || quote.ask === null) return null;
  return (Number(quote.ask.price) / Number(quote.bid.price) - 1) * 100;
}

function rowOf(input: {
  readonly sheet: IolInstrumentSheet;
  readonly species: string;
  readonly quote: StoredQuote | null;
  readonly lastTradedOn: string | null;
  readonly session: string;
  readonly settlesOn: string;
  readonly held: boolean;
}): CatalogRow {
  const { sheet, quote, session, settlesOn, lastTradedOn } = input;
  const traded =
    quote !== null && quote.last !== null && Number(quote.volume ?? 0) > 0;
  const price = traded ? quote.last : (quote?.ask?.price ?? null);
  const spreadPercent = quote === null ? null : spreadOf(quote);
  const schedule = bondSchedule(sheet, settlesOn);
  const feePercent = sheet.subtype === "bill" ? IOL_FEES.bill : IOL_FEES.bond;
  let reading: BondYield | null = null;
  let gap: CatalogGap | null = null;
  if (!schedule.ok) gap = schedule.gap;
  else if (price === null) gap = "no_price";
  else {
    const result = bondYield({
      schedule,
      settlesOn,
      price: Number(price),
      feePercent,
    });
    if (result.ok) reading = result.value;
    else gap = result.gap;
  }
  return {
    symbol: sheet.symbol,
    species: input.species,
    issuer: sheet.issuer,
    sector: localSectorOf(sheet.sector),
    law: sheet.law,
    rating: sheet.rating,
    maturityDate: sheet.maturityDate,
    price,
    priceBasis: price === null ? null : traded ? "traded" : "ask",
    bid: quote?.bid?.price ?? null,
    ask: quote?.ask?.price ?? null,
    spreadPercent,
    amount: traded ? amountOf(quote) : 0,
    lastTradedOn,
    reading,
    gap,
    feePercent,
    paymentsFilled: schedule.ok ? schedule.paymentsFilled : 0,
    couponCorrected: schedule.ok && schedule.couponBasis === "header_annual",
    illiquid:
      lastTradedOn === null || lastTradedOn < subtractDays(session, RECENT_DAYS)
        ? "no_recent_trades"
        : spreadPercent === null
          ? "one_sided"
          : spreadPercent > MAX_SPREAD_PERCENT
            ? "wide_spread"
            : null,
    review: null,
    curveGap: null,
    held: input.held,
  };
}

/**
 * `AL30` cotiza en dólares como `AL30D`, pero un código de cinco letras se abrevia
 * sin regla fija (`BPOC7` es `BPC7D`). Ahí las une el nombre, que IOL repite igual.
 */
function dollarSpecies(
  symbol: string,
  quotes: ReadonlyMap<string, StoredQuote>,
): string {
  const usual = `${symbol}D`;
  const name = quotes.get(symbol)?.name;
  if (quotes.has(usual) || name === undefined) return usual;
  const same = [...quotes.values()].filter(
    (quote) => quote.currency === "USD" && quote.name === name,
  );
  return same.length === 1 ? same[0]!.symbol : usual;
}

/** Los precios van por cada 100 nominales. */
export const amountOf = (quote: Pick<IolQuote, "last" | "volume">) =>
  (Number(quote.last ?? 0) * Number(quote.volume ?? 0)) / 100;

const quantile = (sorted: readonly number[], at: number) => {
  const position = (sorted.length - 1) * at;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low]! + (sorted[high]! - sorted[low]!) * (position - low);
};
const tirOf = (row: CatalogRow) => Number(row.reading!.tir);

/**
 * Un rendimiento a más de una vez y media la distancia entre cuartiles por fuera
 * de ellos es una ficha mal cargada o un riesgo que la TIR no cuenta: se marca y
 * no compite. Uno negativo, igual. Por debajo sólo se mira lo que tarda más de un
 * año: al filo del vencimiento una TIR baja es un centavo de precio.
 */
function reviewed(rows: readonly CatalogRow[]): {
  readonly rows: CatalogRow[];
  readonly medianYield: number | null;
} {
  const yields = rows
    .filter((row) => competes(row) && tirOf(row) >= 0)
    .map(tirOf)
    .sort((a, b) => a - b);
  const enough = yields.length >= MIN_PEERS;
  const q1 = enough ? quantile(yields, 0.25) : 0;
  const q3 = enough ? quantile(yields, 0.75) : 0;
  const ceiling = enough ? q3 + 1.5 * (q3 - q1) : Infinity;
  const floor = enough ? q1 - 1.5 * (q3 - q1) : -Infinity;
  const result = rows.map((row): CatalogRow => {
    if (row.reading === null) return row;
    if (tirOf(row) < 0) return { ...row, review: "negative_yield" };
    if (tirOf(row) > ceiling) return { ...row, review: "far_above_peers" };
    return tirOf(row) < floor && Number(row.reading.modified) > 1
      ? { ...row, review: "far_below_peers" }
      : row;
  });
  const left = result
    .filter(competes)
    .map(tirOf)
    .sort((a, b) => a - b);
  const rank = (row: CatalogRow) =>
    competes(row) ? 0 : row.reading === null ? 3 : row.review === null ? 2 : 1;
  result.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.reading === null || b.reading === null ? 0 : tirOf(b) - tirOf(a)) ||
      a.symbol.localeCompare(b.symbol),
  );
  return {
    rows: result,
    medianYield: left.length < MIN_PEERS ? null : quantile(left, 0.5),
  };
}

/**
 * Un BOPREAL lo emite el BCRA, aunque IOL lo rotule «República Argentina», y rinde
 * varios puntos menos que un bono del Tesoro del mismo plazo.
 */
const isTreasury = (row: CatalogRow) =>
  row.issuer === "República Argentina" && !row.symbol.startsWith("BPO");

/**
 * Compara cada emisión con la curva de las suyas. En bonos en dólares la curva es
 * la del Tesoro, una por ley: una sola promediaría las dos. Una provincia o un
 * BOPREAL se dibujan sin compararse.
 */
function withCurves(
  family: FixedIncomeFamily,
  rows: readonly CatalogRow[],
): { readonly rows: CatalogRow[]; readonly curves: readonly CatalogCurve[] } {
  const groups = family === "bonds_usd" ? CURVE_LAWS : ([null] as const);
  const curves: CatalogCurve[] = [];
  let result = [...rows];
  for (const law of groups) {
    const belongs = (row: CatalogRow) =>
      competes(row) &&
      (law === null || (isTreasury(row) && row.law?.toLowerCase() === law));
    const curve = yieldCurve(
      rows.filter(belongs).map((row) => ({
        duration: Number(row.reading!.modified),
        tir: tirOf(row),
      })),
    );
    if (curve === null) continue;
    curves.push({ law, points: curve.points });
    result = result.map((row) =>
      belongs(row) && Number(row.reading!.modified) > 0
        ? {
            ...row,
            curveGap: tirOf(row) - curve.at(Number(row.reading!.modified)),
          }
        : row,
    );
  }
  return { rows: result, curves };
}

export function buildFixedIncomeCatalog(input: {
  readonly board: QuoteBoard;
  /** `null` si IOL no publica ficha; sin entrada, si no se pidió. */
  readonly sheets: ReadonlyMap<string, IolInstrumentSheet | null>;
  /** Las emisiones que tiene cualquiera de las cuentas. */
  readonly held: ReadonlySet<string>;
}): FixedIncomeCatalog | null {
  const { board, sheets, held } = input;
  const [first] = board.quotes;
  if (first === undefined) return null;
  const { session } = first;
  const settlesOn = settlesOnFrom(session);
  const quotes = new Map(board.quotes.map((quote) => [quote.symbol, quote]));
  const traded = new Map(
    board.activity.map((row) => [row.symbol, row.lastTradedOn]),
  );
  const followed = followedIssues(board);
  const rows = new Map<FixedIncomeFamily, CatalogRow[]>(
    FIXED_INCOME_FAMILIES.map((family) => [family, []]),
  );
  for (const symbol of new Set([...followed, ...held])) {
    const sheet = sheets.get(symbol);
    const family = sheet ? familyOf(sheet) : null;
    if (!sheet || family === null) continue;
    const species =
      family === "notes_usd"
        ? `${symbol.slice(0, -1)}D`
        : family === "bonds_usd"
          ? dollarSpecies(symbol, quotes)
          : symbol;
    rows.get(family)!.push(
      rowOf({
        sheet,
        species,
        quote: quotes.get(species) ?? null,
        lastTradedOn: traded.get(species) ?? null,
        session,
        settlesOn,
        held: held.has(symbol),
      }),
    );
  }
  return {
    session,
    settlesOn,
    capturedAt: board.quotes.reduce(
      (latest, { capturedAt }) => (capturedAt > latest ? capturedAt : latest),
      first.capturedAt,
    ),
    families: FIXED_INCOME_FAMILIES.map((family) => {
      const { rows: ranked, medianYield } = reviewed(rows.get(family)!);
      return { family, medianYield, ...withCurves(family, ranked) };
    }),
    withoutSheet: followed.filter((symbol) => sheets.get(symbol) === null),
    pending: followed.filter((symbol) => !sheets.has(symbol)).length,
  };
}
