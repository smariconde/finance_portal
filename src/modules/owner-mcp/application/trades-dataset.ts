import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import { sessionExits } from "@/modules/trading/domain/daily-pnl";
import type { RoundTrip } from "@/modules/trading/domain/trade-round-trips";
import {
  isoWeekdayOf,
  newYorkHourOf,
  tradingStats,
  TRADING_STATS_VERSION,
  type TradeStats,
} from "@/modules/trading/domain/trading-stats";

import {
  datasetField as field,
  decimalCell,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import { JOURNAL_SOURCES } from "../domain/mcp-tool-catalog";
import { gate } from "../domain/owner-assistant-rights";
import {
  projectTrade,
  type JournalProjectionInput,
  type TradeProjectionInput,
} from "./journal-projection";

/**
 * El dataset `trades` (`owner-mcp-datasets-1.1.0`): una fila por trade del
 * diario, como lo lee `/diario` (`readJournal`). La ficha de un trade es la
 * de `/diario/[trade]`; las estadísticas, las de `/diario/estadisticas`
 * (`trading-stats-1.0.0`). Nunca sale la clave de la cuenta.
 */
const JOURNAL = [...JOURNAL_SOURCES];

export const TRADES_DATASET: DatasetSpec = {
  name: "trades",
  rowIs: "un trade del diario: de cero a cero en un instrumento",
  description:
    "Los trades de Schwab como los arma el diario (FIFO): libro day o swing, P&L realizado, R con el stop planeado, setup y revisión. Las estadísticas agregadas están en get_record stats:trading.",
  guide: "dataset:trades",
  defaultFields: [
    "ref",
    "symbol",
    "status",
    "book",
    "openedOn",
    "closedOn",
    "realizedPnl",
    "currency",
    "setupCode",
    "r",
  ],
  requiredFilters: [],
  defaultOrder: { field: "openedAt", direction: "desc" },
  fields: [
    field({
      name: "ref",
      type: "ref",
      description: "Referencia para get_record: trade:<ref de /diario>.",
      unit: null,
      kind: "reported",
      sources: JOURNAL,
    }),
    field({
      name: "symbol",
      type: "text",
      description: "Símbolo del instrumento.",
      unit: null,
      kind: "reported",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "direction",
      type: "enum",
      values: ["long", "short"],
      description: "Largo o corto.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "status",
      type: "enum",
      values: ["open", "closed", "opened_before_history"],
      description:
        "closed volvió a cero; open sigue abierto; opened_before_history entró antes de la historia y no tiene P&L.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "book",
      type: "enum",
      values: ["day", "swing"],
      description:
        "day si abrió y cerró en la misma sesión de Nueva York; swing si pasó una noche (o sigue abierto).",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "openedAt",
      type: "text",
      description: "Instante de la primera entrada (ISO).",
      unit: null,
      kind: "reported",
      sources: JOURNAL,
    }),
    field({
      name: "openedOn",
      type: "date",
      description: "Sesión de Nueva York de la entrada.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
    }),
    field({
      name: "closedOn",
      type: "date",
      description: "Sesión de la última salida; null si sigue abierto.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
    }),
    field({
      name: "entryHourNy",
      type: "text",
      description: "Hora de reloj de la entrada en Nueva York, 00–23.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "entryWeekday",
      type: "integer",
      description: "Día ISO de la sesión de entrada: 1 lunes … 5 viernes.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "entryQuantity",
      type: "decimal",
      decimals: 0,
      description: "Cantidad que entró (entradas más aumentos).",
      unit: "acciones",
      kind: "reported",
      sources: JOURNAL,
    }),
    field({
      name: "openQuantity",
      type: "decimal",
      decimals: 0,
      description: "Cantidad que sigue abierta; 0 en un trade cerrado.",
      unit: "acciones",
      kind: "reported",
      sources: JOURNAL,
    }),
    field({
      name: "averageEntryPrice",
      type: "decimal",
      decimals: 4,
      description: "Promedio ponderado de las entradas.",
      unit: "currency:currency",
      kind: "computed",
      sources: JOURNAL,
    }),
    field({
      name: "averageExitPrice",
      type: "decimal",
      decimals: 4,
      description: "Promedio ponderado de las salidas; null sin salidas.",
      unit: "currency:currency",
      kind: "computed",
      sources: JOURNAL,
    }),
    field({
      name: "realizedPnl",
      type: "decimal",
      decimals: 2,
      description:
        "Realizado neto de comisiones. En uno abierto, lo de sus salidas; null si abrió antes de la historia.",
      unit: "currency:currency",
      kind: "computed",
      sources: JOURNAL,
      summable: true,
    }),
    field({
      name: "fees",
      type: "decimal",
      decimals: 2,
      description: "Comisiones; null si alguna ejecución no las separa.",
      unit: "currency:currency",
      kind: "reported",
      sources: JOURNAL,
      summable: true,
    }),
    field({
      name: "currency",
      type: "text",
      description: "Moneda del trade.",
      unit: null,
      kind: "reported",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "outcome",
      type: "enum",
      values: ["win", "loss", "breakeven"],
      description:
        "Sólo en cerrados: win si lo realizado es positivo, loss si es negativo. null en abiertos.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "setupCode",
      type: "text",
      description:
        "Setup que el owner anotó o el de la idea vinculada; null sin setup.",
      unit: null,
      kind: "assumption",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "review",
      type: "enum",
      values: ["pending", "reviewed"],
      description: "Si el owner ya revisó el trade.",
      unit: null,
      kind: "assumption",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "r",
      type: "decimal",
      decimals: 2,
      description:
        "Lo realizado en R con el stop planeado (trade-r-multiple-1.0.0); null sin stop, con rReason.",
      unit: "R",
      kind: "computed",
      sources: JOURNAL,
    }),
    field({
      name: "rReason",
      type: "text",
      description: "Por qué no hay R (no_planned_stop, …); null si hay.",
      unit: null,
      kind: "computed",
      sources: JOURNAL,
      groupable: true,
    }),
    field({
      name: "returnPct",
      type: "decimal",
      decimals: 2,
      description: "Lo realizado sobre el costo de lo que salió.",
      unit: "%",
      kind: "computed",
      sources: JOURNAL,
    }),
  ],
};

function outcomeOf(trade: RoundTrip): string | null {
  if (trade.status !== "closed" || trade.realizedPnl === null) return null;
  const value = Number(trade.realizedPnl);
  return value > 0 ? "win" : value < 0 ? "loss" : "breakeven";
}

export function tradeRows(reading: JournalProjectionInput): Row[] {
  return reading.trades.map((trade) => {
    const entry = reading.entries[trade.tradeId];
    return {
      ref: entry === undefined ? null : `trade:${entry.ref}`,
      symbol: trade.symbol,
      direction: trade.direction,
      status: trade.status,
      book: trade.dayTrade ? "day" : "swing",
      openedAt: trade.openedAt,
      openedOn: trade.openedSession,
      closedOn: trade.closedSession,
      entryHourNy: newYorkHourOf(trade.openedAt),
      entryWeekday: Number(isoWeekdayOf(trade.openedSession)),
      entryQuantity: decimalCell(trade.entryQuantity),
      openQuantity: decimalCell(trade.openQuantity),
      averageEntryPrice: decimalCell(trade.averageEntryPrice),
      averageExitPrice: decimalCell(trade.averageExitPrice),
      realizedPnl: decimalCell(trade.realizedPnl),
      fees: decimalCell(trade.fees),
      currency: trade.currency,
      outcome: outcomeOf(trade),
      setupCode: entry?.setupCode ?? null,
      review: entry?.review ?? "pending",
      r: decimalCell(entry?.r.value ?? null),
      rReason: entry?.r.reason ?? null,
      returnPct: decimalCell(entry?.return.percent ?? null),
    };
  });
}

/** La ficha de `/diario/[trade]`: ejecuciones, plan, adherencia y notas. */
export function tradeRecord(
  reading: TradeProjectionInput,
  registry: readonly SourceRegistryEntry[],
) {
  return { ref: `trade:${reading.ref}`, ...projectTrade(reading, registry) };
}

const pct = (fraction: string) => (Number(fraction) * 100).toFixed(2);

function statsOf(stats: TradeStats | null) {
  if (stats === null) return null;
  return {
    trades: stats.trades,
    winners: stats.winners,
    losers: stats.losers,
    breakeven: stats.breakeven,
    winRatePct: pct(stats.winRate),
    realizedPnl: stats.realizedPnl,
    grossProfit: stats.grossProfit,
    grossLoss: stats.grossLoss,
    averageWin: stats.averageWin,
    averageLoss: stats.averageLoss,
    expectancy: stats.expectancy,
    expectancyR: stats.expectancyR,
    profitFactor: stats.profitFactor,
    smallSample: stats.smallSample,
  };
}

/**
 * `stats:trading`: las estadísticas de `/diario/estadisticas` sobre los
 * trades cerrados, con sus cortes. El win rate cuenta el breakeven en el
 * denominador y el R promedio sólo los trades que tienen R (con `n`).
 */
export function tradingStatsRecord(
  reading: JournalProjectionInput,
  registry: readonly SourceRegistryEntry[],
) {
  return {
    ref: "stats:trading",
    formulaVersion: TRADING_STATS_VERSION,
    account: reading.account,
    unread: reading.unread,
    stats: gate(JOURNAL, registry, () => {
      const computed = tradingStats(
        reading.trades.map((trade) => {
          const entry = reading.entries[trade.tradeId];
          return {
            ...trade,
            setupCode: entry?.setupCode ?? null,
            r: entry?.r ?? { value: null, reason: "no_planned_stop" },
          };
        }),
        sessionExits(reading.trades, new Map()),
      );
      if (computed.state !== "ready")
        return { state: computed.state, currencies: computed.currencies };
      return {
        state: computed.state,
        currency: computed.currency,
        excluded: computed.excluded,
        notes: [
          "winRatePct cuenta el breakeven en el denominador.",
          "expectancyR es el promedio de los trades con R; n y missing dicen cuántos.",
          "Los cortes hour y weekday son de la entrada en Nueva York; holding es day o swing.",
        ],
        overall: statsOf(computed.overall),
        cuts: Object.fromEntries(
          Object.entries(computed.cuts).map(([dimension, groups]) => [
            dimension,
            groups.map((group) => ({
              key: group.key,
              ...statsOf(group.stats),
            })),
          ]),
        ),
        drawdown:
          computed.drawdown === null
            ? null
            : {
                max: computed.drawdown.max,
                current: computed.drawdown.current,
              },
      };
    }),
  };
}
