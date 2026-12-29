import { describe, expect, it } from "vitest";

import {
  admitSourceRequests,
  budgetDayOf,
  declaredDailyBudget,
  describeSourceRefusal,
  nextBudgetDayStart,
  resolveEffectiveDailyLimit,
  SOURCE_DAILY_REQUEST_BUDGETS,
  sourceControlSchema,
  type SourceBudgetState,
} from "./source-budget";

const NOW = "2026-09-18T22:30:00.000Z";

function control(overrides: Partial<Record<string, unknown>> = {}) {
  return sourceControlSchema.parse({
    controlId: "11111111-1111-4111-8111-111111111111",
    sourceId: "sec-edgar",
    status: "enabled",
    dailyRequestLimit: null,
    reason: "motivo",
    actor: "owner",
    recordedAt: NOW,
    supersededAt: null,
    ...overrides,
  });
}

function state(overrides: Partial<SourceBudgetState> = {}): SourceBudgetState {
  return {
    sourceId: "sec-edgar",
    day: "2026-09-18",
    used: 0,
    declaredLimit: 2000,
    effectiveLimit: 2000,
    control: null,
    ...overrides,
  };
}

describe("topes declarados", () => {
  it("son los de la matriz de cuotas y no se deducen de la allowlist", () => {
    expect(declaredDailyBudget("sec-edgar")).toBe(2000);
    expect(declaredDailyBudget("datahub-sp500-pddl")).toBe(10);
    expect(declaredDailyBudget("yahoo-finance")).toBe(700);
    expect(declaredDailyBudget("comafi-cedear")).toBe(10);
    expect(declaredDailyBudget("caja-valores-cedear")).toBe(10);
    expect(declaredDailyBudget("damodaran-current-data")).toBe(20);
    expect(declaredDailyBudget("openrouter")).toBe(100);
    expect(declaredDailyBudget("tavily")).toBe(10);
    expect(declaredDailyBudget("bcra-monetarias-v4")).toBe(300);
    expect(declaredDailyBudget("bcra-cambiarias-v1")).toBe(100);
    expect(declaredDailyBudget("bcra-itcrm-xlsx")).toBe(10);
    expect(declaredDailyBudget("bcra-rem-release")).toBe(10);
    expect(declaredDailyBudget("argentina-series-tiempo")).toBe(50);
    expect(declaredDailyBudget("indec-api")).toBe(60);
    expect(declaredDailyBudget("ambito-riesgo-pais")).toBe(10);
    expect(declaredDailyBudget("ambito-riesgo-pais-cotizacion")).toBe(24);
    expect(declaredDailyBudget("alpha-vantage")).toBe(25);
    expect(declaredDailyBudget("ecb-data-portal")).toBe(20);
    // ADR 0093: 800 por día entre las dos cuentas.
    expect(declaredDailyBudget("iol-oauth")).toBe(30);
    expect(declaredDailyBudget("iol-api")).toBe(220);
    expect(declaredDailyBudget("iol-mcp-oauth")).toBe(100);
    expect(declaredDailyBudget("iol-mcp")).toBe(420);
    expect(declaredDailyBudget("iol-mcp-orders")).toBe(30);
    expect(declaredDailyBudget("cafci-planilla")).toBe(6);
    expect(declaredDailyBudget("cnv-emisoras")).toBe(260);
    expect(declaredDailyBudget("fix-scr")).toBe(40);
    expect(declaredDailyBudget("balanz-ahorros")).toBe(60);
    expect(declaredDailyBudget("bcr-cac-pizarra")).toBe(20);
    expect(declaredDailyBudget("bna-fx")).toBe(20);
    expect(declaredDailyBudget("magyp-estimaciones")).toBe(20);
    expect(declaredDailyBudget("magyp-datos-abiertos")).toBe(20);
    expect(declaredDailyBudget("schwab-oauth")).toBe(100);
    expect(declaredDailyBudget("schwab-trader")).toBe(3000);
    expect(declaredDailyBudget("schwab-marketdata")).toBe(2000);
    expect(declaredDailyBudget("portal-mcp")).toBe(2000);
    expect(declaredDailyBudget("portal-mcp-write")).toBe(40);
    expect(declaredDailyBudget("inmuebles-evaluacion")).toBe(24);
    expect(Object.keys(SOURCE_DAILY_REQUEST_BUDGETS).sort()).toEqual([
      "alpha-vantage",
      "ambito-riesgo-pais",
      "ambito-riesgo-pais-cotizacion",
      "argentina-series-tiempo",
      "balanz-ahorros",
      "bcr-cac-pizarra",
      "bcra-calendario-informes",
      "bcra-cambiarias-v1",
      "bcra-itcrm-xlsx",
      "bcra-monetarias-v4",
      "bcra-rem-release",
      "bna-fx",
      "cafci-planilla",
      "caja-valores-cedear",
      "cnv-emisoras",
      "comafi-cedear",
      "cordoba-gobierno-abierto",
      "damodaran-current-data",
      "datahub-sp500-pddl",
      "ecb-data-portal",
      "fix-scr",
      "fred",
      "georef-ar",
      "idecor-geoserver",
      "indec-api",
      "inmuebles-captura",
      "inmuebles-evaluacion",
      "iol-api",
      "iol-mcp",
      "iol-mcp-oauth",
      "iol-mcp-orders",
      "iol-oauth",
      "logo-dev",
      "magyp-datos-abiertos",
      "magyp-estimaciones",
      "openrouter",
      "portal-mcp",
      "portal-mcp-write",
      "schwab-marketdata",
      "schwab-oauth",
      "schwab-trader",
      "sec-edgar",
      "tavily",
      "telegram-bot",
      "yahoo-finance",
    ]);
  });

  it("una fuente sin tope declarado no tiene cuota", () => {
    expect(declaredDailyBudget("openfigi")).toBeNull();
    expect(resolveEffectiveDailyLimit("openfigi", null)).toBeNull();
  });

  it("un control puede bajar el declarado y nunca subirlo", () => {
    expect(
      resolveEffectiveDailyLimit(
        "sec-edgar",
        control({ dailyRequestLimit: 50 }),
      ),
    ).toBe(50);
    expect(
      resolveEffectiveDailyLimit(
        "sec-edgar",
        control({ dailyRequestLimit: 99_999 }),
      ),
    ).toBe(2000);
  });

  it("una fuente deshabilitada tiene tope cero", () => {
    expect(
      resolveEffectiveDailyLimit("sec-edgar", control({ status: "disabled" })),
    ).toBe(0);
  });
});

describe("día del presupuesto", () => {
  it("es el día UTC, no el local", () => {
    expect(budgetDayOf("2026-09-18T22:30:00.000Z")).toBe("2026-09-18");
    // 21:30 en Buenos Aires del 18 es el 19 en UTC.
    expect(budgetDayOf("2026-09-19T00:30:00.000Z")).toBe("2026-09-19");
  });

  it("se repone a las 00:00Z del día siguiente, también a fin de mes y de año", () => {
    expect(nextBudgetDayStart(NOW)).toBe("2026-09-19T00:00:00.000Z");
    expect(nextBudgetDayStart("2026-09-30T23:59:59.000Z")).toBe(
      "2026-10-01T00:00:00.000Z",
    );
    expect(nextBudgetDayStart("2026-12-31T12:00:00.000Z")).toBe(
      "2027-01-01T00:00:00.000Z",
    );
    expect(nextBudgetDayStart("2028-02-28T12:00:00.000Z")).toBe(
      "2028-02-29T00:00:00.000Z",
    );
  });
});

describe("reserva", () => {
  it("admite mientras queden llamadas para el peor caso pedido", () => {
    expect(admitSourceRequests(state({ used: 1934 }), 66, NOW)).toMatchObject({
      status: "allowed",
      remaining: 66,
    });
    expect(admitSourceRequests(state({ used: 1935 }), 66, NOW)).toMatchObject({
      status: "daily_budget_exhausted",
      limit: 2000,
      used: 1935,
      resumesAt: "2026-09-19T00:00:00.000Z",
    });
  });

  it("el kill switch gana sobre el presupuesto, y se nombra distinto", () => {
    expect(
      admitSourceRequests(
        state({
          used: 0,
          effectiveLimit: 0,
          control: control({ status: "disabled", reason: "sondeo manual" }),
        }),
        1,
        NOW,
      ),
    ).toEqual({ status: "source_disabled", reason: "sondeo manual" });
  });

  it("falla cerrado sin tope declarado", () => {
    expect(
      admitSourceRequests(
        state({ declaredLimit: null, effectiveLimit: null }),
        1,
        NOW,
      ),
    ).toEqual({ status: "budget_undeclared" });
  });
});

describe("mensajes", () => {
  it("nombran la fuente y el motivo, sin inventar un default", () => {
    expect(
      describeSourceRefusal("sec-edgar", {
        status: "daily_budget_exhausted",
        limit: 2000,
        used: 2000,
        resumesAt: "2026-09-19T00:00:00.000Z",
      }),
    ).toContain("2026-09-19T00:00:00.000Z");
    expect(
      describeSourceRefusal("sec-edgar", {
        status: "source_disabled",
        reason: "sondeo manual",
      }),
    ).toContain("sondeo manual");
    expect(
      describeSourceRefusal("openfigi", { status: "budget_undeclared" }),
    ).toContain("no declared daily request budget");
  });
});
