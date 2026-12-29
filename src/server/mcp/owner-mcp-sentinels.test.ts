import { propertiesTableOf } from "@/modules/owner-mcp/application/properties-dataset";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createInMemoryNotebookStore } from "@/modules/assistant-notebook/infrastructure/in-memory-notebook-store";
import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { fixtureValuationReading } from "@/modules/owner-mcp/infrastructure/fixture-valuation-reading";
import { buildSavingsPortfolio } from "@/modules/savings/domain/savings-portfolio";
import {
  syntheticSavingsHistory,
  syntheticSavingsReading,
} from "@/modules/savings/infrastructure/synthetic-savings";
import { syntheticTrade } from "@/modules/trading/application/schwab-transaction-store.contract";
import { buildJournal } from "@/modules/trading/domain/journal";
import {
  tradeKeyOf,
  tradeRefOf,
} from "@/modules/trading/domain/trade-annotation";

import {
  SYNTHETIC_ARGENTINA,
  SYNTHETIC_EARNINGS,
  SYNTHETIC_NOW,
} from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { syntheticWealth } from "@/modules/owner-mcp-evals/infrastructure/synthetic-wealth";
import { syntheticProperties } from "@/modules/owner-mcp-evals/infrastructure/synthetic-properties";
import { syntheticChangeStores } from "@/modules/owner-mcp-evals/infrastructure/synthetic-readers";

import { createMcpEngine } from "@/modules/owner-mcp/application/mcp-engine";

import { handleOwnerMcpRequest } from "./handle-owner-mcp-request";
import type { OwnerMcpReaders } from "./owner-mcp-server";

/**
 * Ninguna herramienta devuelve un secreto, la clave de la cuenta ni un ID
 * interno (ADR 0078, sección 2, `TM-02`). Se llama cada herramienta del
 * catálogo con datos que contienen centinelas y se busca cada uno en lo que
 * sale por la ruta.
 */

const TOKEN = Buffer.alloc(32, 3).toString("base64url");
const SETTINGS_CHANGE = {
  kind: "property_settings",
  parameters: { annualReturn: 18 },
  basis: { kind: "owner_preference", detail: "El owner pide 18 % anual." },
} as const;
const THESIS_CHANGE = {
  kind: "property_thesis",
  thesis: "new",
  name: "Norte",
  dealKind: "flip",
  barrios: ["sintetico norte"],
  propertyTypes: ["house"],
} as const;
const ACCOUNT_KEY = "a".repeat(24) + "sentinelaccountkey" + "b".repeat(22);
const SENTINELS = {
  SCHWAB_APP_KEY: "SentinelSchwabAppKey0001",
  SCHWAB_APP_SECRET: "sentinel-schwab-app-secret",
  TRADING_SECRET_KEY: Buffer.alloc(32, 11).toString("base64"),
  DATABASE_URL: "postgres://sentinel-user:sentinel-pass@sentinel-host:5432/db",
  TRADING_DATABASE_URL:
    "postgres://sentinel-user:sentinel-pass@sentinel-trading:5432/trading",
  MCP_ACCESS_TOKEN: TOKEN,
};

afterEach(() => {
  vi.unstubAllEnvs();
});

function journal() {
  const fill = (id: string, quantity: string, net: string, time: string) =>
    syntheticTrade(id, {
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
  return buildJournal(ACCOUNT_KEY, [
    fill("1", "10", "-100.01", "2026-11-09T15:00:00.000Z"),
    fill("2", "-10", "109.99", "2026-11-09T19:00:00.000Z"),
    fill("3", "5", "-50.01", "2026-11-10T15:00:00.000Z"),
  ]);
}

function request(name: string, args: Record<string, unknown>) {
  return new Request("http://127.0.0.1:3000/mcp", {
    method: "POST",
    headers: {
      host: "127.0.0.1:3000",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
}

describe("salidas del MCP", () => {
  it("no contienen secretos, la clave de cuenta ni IDs internos", async () => {
    vi.stubEnv("APP_MODE", "personal");
    vi.stubEnv("APP_RUNTIME_ACCESS", "local");
    for (const [name, value] of Object.entries(SENTINELS)) {
      vi.stubEnv(name, value);
    }
    const { reading, run } = await fixtureValuationReading("fcff");
    expect(reading.state).toBe("run");
    const { trades, summary } = journal();
    const ref = tradeRefOf(tradeKeyOf(trades[0]!));
    const houses = await syntheticProperties(SYNTHETIC_NOW);

    const notebook = createInMemoryNotebookStore([
      {
        kind: "hypothesis",
        subject: "company:AAPL",
        text: "AAPL sigue arriba de su valor.",
        author: "assistant",
        evidence: [],
        prediction: {
          field: "companies.priceToValue",
          operator: "above",
          value: "1",
          dueOn: "2026-01-01",
        },
        writtenAt: "2025-12-01T12:00:00.000Z",
      },
    ]);
    const changes = syntheticChangeStores();
    const readers: OwnerMcpReaders = {
      now: () => SYNTHETIC_NOW,
      wealth: syntheticWealth(SYNTHETIC_NOW),
      savings: async () =>
        buildSavingsPortfolio({
          reading: syntheticSavingsReading(),
          sheets: new Map(),
        }),
      savingsHistory: async () => syntheticSavingsHistory(),
      notebook: notebook.list,
      companies: async () => ({
        version: "valued-companies-1.0.0" as never,
        companies: [],
      }),
      valuation: async () => reading,
      journal: async () => ({
        account: { lastFour: "6789" },
        trades,
        summary,
        entries: Object.fromEntries(
          trades.map((trade) => [
            trade.tradeId,
            {
              ref: tradeRefOf(tradeKeyOf(trade)),
              setupCode: null,
              review: "pending" as const,
              r: { value: null, reason: "no_planned_stop" as const },
              return: {
                percent: null,
                scope: null,
                reason: "no_exits" as const,
              },
            },
          ]),
        ),
        lastSyncAt: "2026-11-16T12:00:00.000Z",
        historyFrom: "2025-11-16",
        unread: [],
      }),
      trade: async (candidate) =>
        candidate !== ref
          ? null
          : {
              lastFour: "6789",
              ref,
              trade: trades[0]!,
              annotation: null,
              linkedPlan: null,
              risk: { value: null, reason: "no_planned_stop" },
              r: { value: null, reason: "no_planned_stop" },
              rewardRisk: {
                value: null,
                entryBasis: null,
                reason: "no_stop",
              },
              unread: [],
            },
      ideas: async () => ({
        ideas: [
          {
            ideaId: "idea-sentinel-id",
            revisionId: "revision-sentinel-id",
            accountKey: ACCOUNT_KEY,
            revision: 1,
            version: "pre-market-plan-1.1.0",
            formulaVersion: "position-size-risk-2.0.0",
            liquidationValue: "10000",
            riskPercent: "1",
            recordedAt: "2026-11-16T11:00:00.000Z",
            symbol: "SYN",
            setupCode: null,
            book: "swing",
            entry: "10",
            quantity: "10",
            manualStop: "9",
            manualTarget: "12",
            stopMode: "manual",
            targetMode: "manual",
            notes: "",
            status: "active",
          },
        ],
      }),
      sectorRisk: async () => null,
      sectorDivergence: async (sector) => ({
        version: "sector-divergence-matrix-1.0.0",
        sectorCode: sector,
        knownAt: SYNTHETIC_NOW,
        rows: [],
        coverage: { issuers: 0, issuersWithFiscalYear: 0 },
      }),
      argentina: async () => SYNTHETIC_ARGENTINA,
      calendar: async () => ({
        at: SYNTHETIC_NOW,
        earnings: SYNTHETIC_EARNINGS.map((report) => ({
          ...report,
          previousDate: null,
        })),
        publications: [],
      }),
      properties: async () => propertiesTableOf(houses.model),
      propertiesModel: async () => houses.model,
      propertyChanges: async () => ({
        settings: await changes.settings.readLatest(),
        theses: await changes.theses.listLatest(),
        barrios: new Set(["sintetico norte"]),
      }),
    };
    // El apply lleva el hash de su vista previa, preparada con el mismo motor.
    const preview = await createMcpEngine({
      readers,
      registry: DEMO_SOURCE_REGISTRY,
    }).prepareChange(SETTINGS_CHANGE);
    const APPLY = {
      change: SETTINGS_CHANGE,
      reason: "Presupuesto recibido por el owner.",
      revision: preview.revision,
      previewHash: preview.previewHash,
    };
    const digest = parseMcpAccessToken(TOKEN);
    if (!digest.ok) throw new Error("fixture token must parse");

    const bodies: string[] = [];
    for (const [name, args] of [
      ["get_overview", {}],
      ["query_data", { dataset: "trades", limit: 200 }],
      ["query_data", { dataset: "trade_ideas" }],
      ["get_record", { ref: `trade:${ref}` }],
      ["get_record", { ref: "stats:trading" }],
      ["query_data", { dataset: "wealth_positions" }],
      ["query_data", { dataset: "wealth_flows" }],
      ["query_data", { dataset: "savings_positions" }],
      ["query_data", { dataset: "savings_returns" }],
      ["query_data", { dataset: "savings_movements" }],
      ["query_data", { dataset: "bonds" }],
      ["get_record", { ref: "wealth:cash" }],
      ["search", { text: "SYN", kinds: ["trade"] }],
      [
        "query_data",
        {
          dataset: "sector_divergence",
          filters: [{ field: "sector", op: "eq", value: "energy" }],
        },
      ],
      [
        "query_data",
        {
          dataset: "argentina_series",
          filters: [
            {
              field: "series",
              op: "in",
              value: ["usd_official", "country_risk"],
            },
            { field: "date", op: "gte", value: "2026-11-01" },
          ],
        },
      ],
      [
        "query_data",
        {
          dataset: "calendar_events",
          filters: [{ field: "date", op: "gte", value: "2026-12-01" }],
        },
      ],
      ["get_guide", { topic: "dataset:argentina_series" }],
      ["get_guide", { topic: "property:parameters" }],
      ["get_guide", { topic: "dataset:companies" }],
      ["search", { text: "sintetico" }],
      ["query_data", { dataset: "properties", limit: 200 }],
      ["get_record", { ref: "company:AAPL", view: "evidence" }],
      ["get_record", { ref: "company:AAPL", view: "full" }],
      ["get_record", { ref: "property:remax-ar.SYN-H001", view: "evidence" }],
      ["get_record", { ref: "company:AAPL", view: "drivers" }],
      ["query_data", { dataset: "notes" }],
      ["get_record", { ref: "note:1" }],
      [
        "write_note",
        {
          kind: "observation",
          subject: "company:AAPL",
          text: "Se miró la valuación.",
        },
      ],
      [
        "simulate",
        {
          model: "valuation",
          ref: "company:AAPL",
          scenarios: [{ ebitMarginPct: 20 }, { discountRatePct: 10 }],
        },
      ],
      [
        "simulate",
        { model: "property", scenarios: [{ parameters: { annualReturn: 5 } }] },
      ],
      ["get_guide", { topic: "change:property" }],
      ["get_guide", { topic: "property:theses" }],
      ["prepare_change", { change: SETTINGS_CHANGE }],
      ["apply_change", APPLY],
      ["prepare_change", { change: THESIS_CHANGE }],
    ] as const) {
      const response = await handleOwnerMcpRequest(request(name, args), {
        health: getConfigHealth(process.env),
        tokenDigests: { full: digest.digest, read: null },
        allowedHostnames: ["127.0.0.1"],
        budget: {
          consume: async () => ({ status: "allowed", used: 1, remaining: 1 }),
        },
        readers: () => readers,
        notebook: () => notebook,
        propertyChanges: () => changes,
        registry: DEMO_SOURCE_REGISTRY,
        requestId: "req-sentinel",
        now: () => 0,
        clock: () => "2026-11-16T12:00:00.000Z",
        log: () => undefined,
      });
      const text = await response.text();
      expect(text, name).not.toContain('\\"error\\"');
      bodies.push(text);
    }

    // El apply de arriba guardó, con su autor y su motivo.
    expect(changes.settings.revisions()).toMatchObject([
      { revision: 1, provenance: { author: "assistant" } },
    ]);
    const all = bodies.join("\n");
    expect(all).toContain("SYN-H001");
    expect(all).toContain("6789");
    for (const [name, value] of Object.entries(SENTINELS)) {
      expect(all, name).not.toContain(value);
    }
    for (const forbidden of [
      ACCOUNT_KEY,
      "sentinelaccountkey",
      "accountKey",
      run.valuationRunId,
      run.subject.legalEntityId,
      run.subject.securityId,
      "idea-sentinel-id",
      "revision-sentinel-id",
    ]) {
      expect(all).not.toContain(forbidden);
    }
  });
});
