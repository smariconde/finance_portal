import { describe, expect, it } from "vitest";

import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import { syntheticTrade } from "@/modules/trading/application/schwab-transaction-store.contract";
import { buildJournal } from "@/modules/trading/domain/journal";

import { tradeRows, tradingStatsRecord } from "./trades-dataset";

function fill(id: string, quantity: string, net: string, time: string) {
  return syntheticTrade(id, {
    executedAt: time,
    netAmount: net,
    fees: "0.01",
    instrument: {
      instrumentId: "77",
      symbol: "SYN",
      assetType: "EQUITY",
      instrumentType: "COMMON_STOCK",
      description: null,
      quantity,
      price: "10",
      positionEffect: quantity.startsWith("-") ? "CLOSING" : "OPENING",
    },
  });
}

const { trades, summary } = buildJournal("acct-hmac", [
  fill("1", "10", "-100.01", "2026-11-09T15:00:00.000Z"),
  fill("2", "-10", "109.99", "2026-11-09T19:00:00.000Z"),
  fill("3", "5", "-50.01", "2026-11-10T15:00:00.000Z"),
  fill("4", "-5", "44.99", "2026-11-12T15:00:00.000Z"),
]);
const reading = {
  account: { lastFour: "6789" },
  trades,
  summary,
  entries: {},
  lastSyncAt: null,
  historyFrom: null,
  unread: [],
};

describe("trades", () => {
  it("una fila por trade, con el libro y el resultado, sin la cuenta", () => {
    const rows = tradeRows(reading);

    expect(
      rows.map((row) => [row.openedOn, row.book, row.outcome, row.realizedPnl]),
    ).toEqual([
      ["2026-11-09", "day", "win", 9.98],
      ["2026-11-10", "swing", "loss", -5.02],
    ]);
    expect(rows.every((row) => row.r === null)).toBe(true);
    expect(rows[0]!.rReason).toBeNull();
    expect(JSON.stringify(rows)).not.toContain("acct-hmac");
  });

  it("las estadísticas cuentan el breakeven y no inventan R", () => {
    const record = tradingStatsRecord(reading, DEMO_SOURCE_REGISTRY);

    expect(record.stats).toMatchObject({
      withheld: null,
      state: "ready",
      overall: { trades: 2, winners: 1, losers: 1, winRatePct: "50.00" },
    });
    expect(JSON.stringify(record)).not.toContain("acct-hmac");
  });

  it("sin el derecho de Schwab, las estadísticas salen con su motivo", () => {
    const registry = DEMO_SOURCE_REGISTRY.map((entry) =>
      entry.sourceId === "schwab-trader"
        ? {
            ...entry,
            rights: { ...entry.rights, ownerAssistant: "restricted" as const },
          }
        : entry,
    );

    expect(tradingStatsRecord(reading, registry).stats).toEqual({
      withheld: [
        {
          sourceId: "schwab-trader",
          reason: "rights.ownerAssistant:restricted",
        },
      ],
    });
  });
});
