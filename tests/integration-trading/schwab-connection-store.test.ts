import { randomUUID } from "node:crypto";

import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { describeFinvizStrategyStoreContract } from "@/modules/finviz-screener/application/finviz-strategy-store.contract";
import { describeSourceBudgetStoreContract } from "@/modules/ingestion/application/source-budget-store.contract";
import { describeSchwabConnectionStoreContract } from "@/modules/trading/application/schwab-connection-store.contract";
import { describeSchwabTransactionStoreContract } from "@/modules/trading/application/schwab-transaction-store.contract";
import { describeTradeAnnotationStoreContract } from "@/modules/trading/application/trade-annotation-store.contract";
import { describeTradingRiskSettingsStoreContract } from "@/modules/trading/application/trading-risk-settings-store.contract";
import { describeTradingRoutineStoreContract } from "@/modules/trading/application/trading-routine-store.contract";
import { createPostgresFinvizStrategyStore } from "@/server/db/trading/postgres-finviz-strategy-store";
import { createPostgresSchwabConnectionStore } from "@/server/db/trading/postgres-schwab-connection-store";
import { createPostgresSchwabTransactionStore } from "@/server/db/trading/postgres-schwab-transaction-store";
import { createPostgresTradingSourceBudgetStore } from "@/server/db/trading/postgres-source-budget-store";
import { createPostgresTradeAnnotationStore } from "@/server/db/trading/postgres-trade-annotation-store";
import { createPostgresTradingRiskSettingsStore } from "@/server/db/trading/postgres-trading-risk-settings-store";
import { createPostgresTradingRoutineStore } from "@/server/db/trading/postgres-trading-routine-store";
import { createPostgresPreMarketStore } from "@/server/db/trading/postgres-pre-market-store";
import {
  describeWealthAccountStoreContract,
  wealthRun,
  writeEveryPart,
} from "@/modules/wealth/application/wealth-account-store.contract";
import { describeWealthAlertStoreContract } from "@/modules/wealth/application/wealth-alert-store.contract";
import { describeWealthHolderStoreContract } from "@/modules/wealth/application/wealth-holder-store.contract";
import { describeOrderRequestStoreContract } from "@/modules/wealth/application/order-request-store.contract";
import { createPostgresOrderRequestStore } from "@/server/db/trading/postgres-order-request-store";
import { describeWealthPolicyStoreContract } from "@/modules/wealth/application/wealth-policy-store.contract";
import { describeWealthProjectionStoreContract } from "@/modules/wealth/application/wealth-projection-store.contract";
import { createPostgresWealthPolicyStore } from "@/server/db/trading/postgres-wealth-policy-store";
import { createPostgresWealthProjectionStore } from "@/server/db/trading/postgres-wealth-projection-store";
import { createPostgresWealthAccountStore } from "@/server/db/trading/postgres-wealth-account-store";
import { createPostgresWealthAlertStore } from "@/server/db/trading/postgres-wealth-alert-store";
import { createPostgresWealthHolderStore } from "@/server/db/trading/postgres-wealth-holder-store";
import type { RoundTrip } from "@/modules/trading/domain/trade-round-trips";
import {
  DEFAULT_RISK_SETTINGS,
  TRADING_RULES_VERSION,
} from "@/modules/trading/domain/trading-rules";
import * as schema from "@/server/db/trading/schema";

/**
 * Los almacenes de la base de trading pasan los mismos contratos que sus dobles
 * en memoria: el presupuesto, el mismo que el de la base de análisis
 * (ADR 0020), la conexión con Schwab, sus transacciones y las anotaciones del
 * diario con su rutina, las reglas propias (ADR 0076) y las estrategias del
 * screener de Finviz (`F11-13`).
 */
const client: Sql = postgres(process.env.TRADING_DATABASE_TEST_URL!.trim(), {
  max: 4,
  prepare: false,
  connect_timeout: 10,
  onnotice: () => {},
});
const database = drizzle(client, { schema });

beforeEach(async () => {
  await client`delete from wealth_holders`;
  await client`delete from wealth_instrument_sheets`;
  await client`delete from wealth_fixed_income_quotes`;
  await client`delete from wealth_fund_quotes`;
  await client`delete from wealth_repo_rates`;
  await client`delete from wealth_issuer_checks`;
  await client`delete from wealth_issuer_statements`;
  await client`delete from wealth_issuer_ratings`;
  await client`delete from wealth_policies`;
  await client`delete from wealth_projections`;
  await client`delete from wealth_alerts`;
  await client`delete from wealth_holder_deletions`;
  await client`delete from finviz_screener_strategies`;
  await client`delete from pre_market_trade_links`;
  await client`delete from pre_market_ideas`;
  await client`delete from trading_risk_settings`;
  await client`delete from session_routines`;
  await client`delete from routine_items`;
  await client`delete from trade_annotations`;
  await client`delete from trading_setups`;
  await client`delete from schwab_transactions`;
  await client`delete from schwab_transaction_runs`;
  await client`delete from schwab_transaction_sync`;
  await client`delete from schwab_accounts`;
  await client`delete from schwab_connection_events`;
  await client`delete from schwab_connections`;
  await client`delete from schwab_oauth_states`;
});

afterAll(async () => {
  await client.end();
});

describeSourceBudgetStoreContract("trading postgres", {
  createStore: (budgets) =>
    createPostgresTradingSourceBudgetStore(database, budgets),
});

describeSchwabConnectionStoreContract("trading postgres", () =>
  createPostgresSchwabConnectionStore(database),
);

describeSchwabTransactionStoreContract("trading postgres", () =>
  createPostgresSchwabTransactionStore(database),
);

describeTradeAnnotationStoreContract("trading postgres", () => {
  const transactions = createPostgresSchwabTransactionStore(database);
  return {
    store: createPostgresTradeAnnotationStore(database),
    recordAccount: (accountKey) =>
      transactions.recordAccount(
        { accountKey, lastFour: "5678" },
        "2026-11-14T15:00:00.000Z",
      ),
  };
});

describeTradingRoutineStoreContract("trading postgres", () =>
  createPostgresTradingRoutineStore(database),
);

describeTradingRiskSettingsStoreContract("trading postgres", () =>
  createPostgresTradingRiskSettingsStore(database),
);

describeWealthPolicyStoreContract("trading postgres", () =>
  createPostgresWealthPolicyStore(database),
);

describeWealthProjectionStoreContract("trading postgres", () =>
  createPostgresWealthProjectionStore(database),
);

describeWealthAlertStoreContract("trading postgres", () =>
  createPostgresWealthAlertStore(database),
);

describeWealthHolderStoreContract("trading postgres", () =>
  createPostgresWealthHolderStore(database),
);

describe("wealth holders, trading postgres", () => {
  const holderId = "aaaaaaaa-0000-4000-8000-000000000001";
  const deletionId = "dddddddd-0000-4000-8000-000000000001";

  it("leaves a deletion record that does not say whose it was", async () => {
    const store = createPostgresWealthHolderStore(database);
    const now = "2026-12-23T15:00:00.000Z";
    await store.createHolder({
      holderId,
      name: "Titular A",
      currency: "ARS",
      now,
    });
    await store.deleteHolder(holderId, { deletionId, now });
    const rows = await client`select * from wealth_holder_deletions`;
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!).sort()).toEqual(["deleted_at", "deletion_id"]);
    expect(rows[0]!.deletion_id).toBe(deletionId);
  });

  it("rolls the whole deletion back when its record cannot be written", async () => {
    const store = createPostgresWealthHolderStore(database);
    const now = "2026-12-23T15:00:00.000Z";
    await client`insert into wealth_holder_deletions values (${deletionId}, now())`;
    await store.createHolder({
      holderId,
      name: "Titular A",
      currency: "ARS",
      now,
    });
    await expect(
      store.deleteHolder(holderId, { deletionId, now }),
    ).rejects.toThrow();
    expect(await store.listHolders()).toHaveLength(1);
  });

  it("refuses an assistant permission without an account", async () => {
    await expect(
      client`insert into wealth_holders values (${holderId}, 'Titular A', 'ARS', true, null, now(), now())`,
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("trading rules 1.0.0 revisions, trading postgres", () => {
  it("reads a revision without books as nulls and saves over it complete", async () => {
    await client`
      insert into trading_risk_settings (
        revision_id, revision, version, risk_per_trade_percent,
        open_risk_percent, daily_loss_percent, max_trades_per_session,
        max_consecutive_losses, recorded_at
      ) values (
        gen_random_uuid(), 1, 'trading-rules-1.0.0', 2, 6, 4, 3, 3,
        '2026-11-15T12:00:00Z'
      )`;
    const store = createPostgresTradingRiskSettingsStore(database);
    expect(await store.readCurrent()).toMatchObject({
      revision: 1,
      riskPerTradePercent: "2",
      swingAllocationPercent: null,
      dayRiskPerTradePercent: null,
    });
    const saved = await store.save({
      baseRevision: 1,
      settings: { ...DEFAULT_RISK_SETTINGS, dailyLossPercent: "4" },
      version: TRADING_RULES_VERSION,
      recordedAt: "2026-11-25T12:00:00.000Z",
    });
    expect(saved).toMatchObject({
      state: "saved",
      settings: {
        revision: 2,
        swingAllocationPercent: "70",
        dayRiskPerTradePercent: "0.5",
      },
    });
  });

  it("refuses half a split and a day risk above the daily loss", async () => {
    for (const [allocation, dayRisk] of [
      [70, null],
      [null, 0.5],
      [70, 5],
    ] as const) {
      await expect(
        client`
          insert into trading_risk_settings (
            revision_id, revision, version, risk_per_trade_percent,
            open_risk_percent, daily_loss_percent, swing_allocation_percent,
            day_risk_per_trade_percent, recorded_at, superseded_at
          ) values (
            gen_random_uuid(), 90, 'trading-rules-2.0.0', 2, 6, 4,
            ${allocation}, ${dayRisk}, now(), now()
          )`,
      ).rejects.toMatchObject({ code: "23514" });
    }
  });
});

describeFinvizStrategyStoreContract("trading postgres", () =>
  createPostgresFinvizStrategyStore(database),
);

const accountKey = "a".repeat(64);
const fields = {
  symbol: "AAPL",
  setupCode: "breakout",
  book: "day" as const,
  entry: "100",
  quantity: "50",
  manualStop: null,
  manualTarget: null,
  stopMode: "automatic" as const,
  targetMode: "one_to_two" as const,
  notes: "Ruptura del rango",
  status: "active" as const,
};
const trade = (fillId: string, openedAt = "2026-11-16T15:00:00.000Z") =>
  ({
    tradeId: `${accountKey}:schwab:123:${fillId}`,
    accountKey,
    symbol: "AAPL",
    openedAt,
    openedSession: "2026-11-16",
    status: "open",
    direction: "long",
    currency: "USD",
    assetType: "EQUITY",
  }) as RoundTrip;

describe("pre-market plans, trading postgres", () => {
  it("guarda revisiones y conserva la anterior al corregir el stop", async () => {
    await createPostgresSchwabTransactionStore(database).recordAccount(
      { accountKey, lastFour: "5678" },
      "2026-11-16T10:00:00.000Z",
    );
    const store = createPostgresPreMarketStore(database);
    const ideaId = "11111111-1111-4111-8111-111111111111";
    const first = await store.save({
      accountKey,
      ideaId,
      baseRevision: null,
      fields,
      liquidationValue: "10000",
      riskPercent: "2",
      recordedAt: "2026-11-16T13:00:00.000Z",
    });
    expect(first.state).toBe("saved");
    expect(
      (
        await store.save({
          accountKey,
          ideaId,
          baseRevision: 1,
          fields: { ...fields },
          liquidationValue: "10000",
          riskPercent: "2",
          recordedAt: "2026-11-16T13:30:00.000Z",
        })
      ).state,
    ).toBe("unchanged");
    const second = await store.save({
      accountKey,
      ideaId,
      baseRevision: 1,
      fields: { ...fields, stopMode: "manual", manualStop: "95" },
      liquidationValue: "10000",
      riskPercent: "2",
      recordedAt: "2026-11-16T14:00:00.000Z",
    });
    expect(second.state).toBe("saved");
    expect(
      await store.save({
        accountKey,
        ideaId,
        baseRevision: 1,
        fields,
        liquidationValue: "10000",
        riskPercent: "2",
        recordedAt: "2026-11-16T14:30:00.000Z",
      }),
    ).toEqual({ state: "conflict" });
    const revisions = await store.listRevisions(accountKey, ideaId);
    expect(
      revisions.map((revision) => [revision.revision, revision.manualStop]),
    ).toEqual([
      [2, "95"],
      [1, null],
    ]);
    expect(
      (await store.listCurrent(accountKey)).map((idea) => idea.revision),
    ).toEqual([2]);
  });

  it("une sólo una idea inequívoca anterior al trade y congela su revisión", async () => {
    await createPostgresSchwabTransactionStore(database).recordAccount(
      { accountKey, lastFour: "5678" },
      "2026-11-16T10:00:00.000Z",
    );
    const store = createPostgresPreMarketStore(database);
    const ideaId = "22222222-2222-4222-8222-222222222222";
    await store.save({
      accountKey,
      ideaId,
      baseRevision: null,
      fields,
      liquidationValue: "10000",
      riskPercent: "2",
      recordedAt: "2026-11-16T13:00:00.000Z",
    });
    expect(
      await store.reconcile(
        accountKey,
        [trade("321")],
        "2026-11-16T16:00:00.000Z",
      ),
    ).toBe(1);
    const before = await store.readLink(accountKey, "schwab:123:321");
    expect(before?.idea.revision).toBe(1);
    expect(before?.idea.recordedAt).toBe("2026-11-16T13:00:00.000Z");
    await store.save({
      accountKey,
      ideaId,
      baseRevision: 1,
      fields: { ...fields, entry: "101" },
      liquidationValue: "10000",
      riskPercent: "2",
      recordedAt: "2026-11-16T17:00:00.000Z",
    });
    expect(
      (await store.readLink(accountKey, "schwab:123:321"))?.idea.entry,
    ).toBe("100");
    expect(
      await store.link(
        accountKey,
        ideaId,
        trade("322"),
        "2026-11-16T18:00:00.000Z",
      ),
    ).toBe("conflict");
  });

  it("no atribuye automáticamente dos ideas del mismo ticker ni una posterior", async () => {
    await createPostgresSchwabTransactionStore(database).recordAccount(
      { accountKey, lastFour: "5678" },
      "2026-11-16T10:00:00.000Z",
    );
    const store = createPostgresPreMarketStore(database);
    for (const ideaId of [
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
    ])
      await store.save({
        accountKey,
        ideaId,
        baseRevision: null,
        fields,
        liquidationValue: "10000",
        riskPercent: "2",
        recordedAt: "2026-11-16T13:00:00.000Z",
      });
    expect(
      await store.reconcile(
        accountKey,
        [trade("321")],
        "2026-11-16T16:00:00.000Z",
      ),
    ).toBe(0);
    expect(
      await store.link(
        accountKey,
        "33333333-3333-4333-8333-333333333333",
        trade("321", "2026-11-16T12:00:00.000Z"),
        "2026-11-16T16:00:00.000Z",
      ),
    ).toBe("ineligible");
    expect(
      await store.link(
        accountKey,
        "33333333-3333-4333-8333-333333333333",
        { ...trade("322"), currency: "EUR" },
        "2026-11-16T16:00:00.000Z",
      ),
    ).toBe("ineligible");
    expect(await store.readLink(accountKey, "schwab:123:321")).toBeNull();
  });
});

describeWealthAccountStoreContract("trading postgres", async (holders) => {
  const created = createPostgresWealthHolderStore(database);
  for (const [index, holderId] of holders.entries()) {
    await created.createHolder({
      holderId,
      name: `Titular ${index}`,
      currency: "ARS",
      now: "2026-12-23T12:00:00.000Z",
    });
  }
  return createPostgresWealthAccountStore(database);
});

describeOrderRequestStoreContract("trading postgres", async () => {
  const holders = createPostgresWealthHolderStore(database);
  const [holder, denied] = [randomUUID(), randomUUID()];
  for (const holderId of [holder, denied])
    await holders.createHolder({
      holderId,
      name: `Titular ${holderId.slice(0, 4)}`,
      currency: "ARS",
      now: "2026-12-23T12:00:00.000Z",
    });
  await client`
    update wealth_holders
    set assistant_allowed = true, client_key = decode(${"ab".repeat(32)}, 'hex')
    where holder_id = ${holder}`;
  return { store: createPostgresOrderRequestStore(database), holder, denied };
});

describe("wealth accounts of a deleted holder", () => {
  it("takes everything of that holder and nothing of the other", async () => {
    const holders = createPostgresWealthHolderStore(database);
    const accounts = createPostgresWealthAccountStore(database);
    const [a, b] = [randomUUID(), randomUUID()];
    for (const holderId of [a, b]) {
      await holders.createHolder({
        holderId,
        name: `Titular ${holderId.slice(0, 4)}`,
        currency: "USD",
        now: "2026-12-23T12:00:00.000Z",
      });
      await writeEveryPart(accounts, holderId);
    }
    const count = async (holderId: string) => {
      const rows = [];
      for (const table of [
        "wealth_account_snapshots",
        "wealth_account_days",
        "wealth_movements",
        "wealth_sync_runs",
        "wealth_account_sync",
      ]) {
        const [row] = await client<{ n: number }[]>`
          select count(*)::int as n from ${client(table)}
          where holder_id = ${holderId}`;
        rows.push(row!.n);
      }
      return rows;
    };
    expect(await count(a)).toEqual([1, 2, 1, 4, 1]);
    await client`delete from wealth_holders where holder_id = ${a}`;
    expect(await count(a)).toEqual([0, 0, 0, 0, 0]);
    expect(await count(b)).toEqual([1, 2, 1, 4, 1]);
  });

  it("does not claim nor log for a holder that is gone", async () => {
    const accounts = createPostgresWealthAccountStore(database);
    const gone = randomUUID();
    expect(
      await accounts.claim(
        gone,
        "2026-12-23T15:00:00.000Z",
        "2026-12-23T15:02:00.000Z",
      ),
    ).toBe(false);
    await accounts.fail(
      gone,
      "2026-12-23T15:02:00.000Z",
      wealthRun("account", { status: "failed", code: "http_500" }),
    );
    const [row] = await client<{ n: number }[]>`
      select count(*)::int as n from wealth_sync_runs`;
    expect(row!.n).toBe(0);
  });
});
