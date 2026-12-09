import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";
import type { ValuationResultReading } from "@/modules/valuation/application/read-valuation-result";
import type { ValuedCompaniesReading } from "@/modules/valuation/application/read-valued-companies";
import { reviewOfRun } from "@/modules/valuation/domain/run-review";
import type { ValuationRun } from "@/modules/valuation/domain/valuation-run";
import { valuationVerdict } from "@/modules/valuation/domain/valuation-verdict";

import {
  decimalCell,
  type DatasetSpec,
  type FieldSpec,
  type Row,
} from "../domain/dataset-catalog";
import {
  VALUATION_CEDEAR_SOURCES,
  VALUATION_MARKET_SOURCES,
  VALUATION_RUN_SOURCES,
} from "../domain/mcp-tool-catalog";
import { gate } from "../domain/owner-assistant-rights";
import { companyRef } from "../domain/record-ref";
import { projectValuationResult } from "./valuation-projection";

/**
 * El dataset `companies` (`owner-mcp-datasets-1.0.0`): una fila por empresa,
 * su última valuación como la lista de `/valuacion` (`readValuedCompanies`).
 * La ficha (`get_record`) lee la página del ticker (`readValuationResult`).
 */
const RUN = [...VALUATION_RUN_SOURCES];
const MARKET = [...VALUATION_MARKET_SOURCES];

const METHODS = [
  "fcff_base",
  "normalized_fcff",
  "fcff_three_stage",
  "revenue_margin_survival",
  "excess_return",
] as const;

const field = (
  spec: Omit<FieldSpec, "filterable" | "groupable" | "summable"> &
    Partial<Pick<FieldSpec, "filterable" | "groupable" | "summable">>,
): FieldSpec => ({
  filterable: true,
  groupable: false,
  summable: false,
  ...spec,
});

export const COMPANIES_DATASET: DatasetSpec = {
  name: "companies",
  rowIs: "la última valuación registrada de una empresa",
  description:
    "Empresas valuadas por el portal: método, estado, valor por acción, cierre al día de la corrida y price/value. Sólo lo guardado; nunca recalcula.",
  guide: "dataset:companies",
  defaultFields: [
    "ref",
    "ticker",
    "method",
    "status",
    "asOf",
    "currency",
    "valuePerShare",
    "close",
    "priceToValue",
  ],
  requiredFilters: [],
  defaultOrder: { field: "ticker", direction: "asc" },
  fields: [
    field({
      name: "ref",
      type: "ref",
      description: "Referencia para get_record: company:<ticker>.",
      unit: null,
      kind: "reported",
      sources: RUN,
    }),
    field({
      name: "ticker",
      type: "text",
      description: "Ticker al corte de la corrida.",
      unit: null,
      kind: "reported",
      sources: RUN,
    }),
    field({
      name: "legalName",
      type: "text",
      description: "Nombre legal del emisor.",
      unit: null,
      kind: "reported",
      sources: RUN,
    }),
    field({
      name: "method",
      type: "enum",
      values: METHODS,
      description:
        "Método de la corrida: fcff_base (DCF), normalized_fcff (cíclicas), fcff_three_stage (crecimiento), revenue_margin_survival, excess_return (financieras).",
      unit: null,
      kind: "computed",
      sources: RUN,
      groupable: true,
    }),
    field({
      name: "status",
      type: "enum",
      values: ["computed", "requires_review", "rejected"],
      description:
        "Estado guardado: rejected no tiene valor; requires_review falló un control de revisión o es un método experimental.",
      unit: null,
      kind: "computed",
      sources: RUN,
      groupable: true,
    }),
    field({
      name: "experimental",
      type: "boolean",
      description:
        "El método es experimental (cíclicas, crecimiento, financieras).",
      unit: null,
      kind: "computed",
      sources: RUN,
      groupable: true,
    }),
    field({
      name: "requiresReview",
      type: "boolean",
      description: "Un control de revisión falló en esa corrida.",
      unit: null,
      kind: "computed",
      sources: RUN,
      groupable: true,
    }),
    field({
      name: "asOf",
      type: "date",
      description: "Fecha de valuación de la corrida.",
      unit: null,
      kind: "reported",
      sources: RUN,
    }),
    field({
      name: "currency",
      type: "text",
      description: "Moneda del valor por acción.",
      unit: null,
      kind: "reported",
      sources: RUN,
      groupable: true,
    }),
    field({
      name: "valuePerShare",
      type: "decimal",
      decimals: 2,
      description:
        "Valor por acción del caso base; null si la corrida fue rechazada.",
      unit: "currency:currency",
      kind: "estimate",
      sources: RUN,
    }),
    field({
      name: "close",
      type: "decimal",
      decimals: 2,
      description: "Cierre crudo al asOf de la corrida, nunca otro día.",
      unit: "currency:closeCurrency",
      kind: "reported",
      sources: MARKET,
    }),
    field({
      name: "closeCurrency",
      type: "text",
      description: "Moneda del cierre.",
      unit: null,
      kind: "reported",
      sources: MARKET,
      groupable: true,
    }),
    field({
      name: "closeDate",
      type: "date",
      description: "Día del cierre.",
      unit: null,
      kind: "reported",
      sources: MARKET,
    }),
    field({
      name: "priceToValue",
      type: "decimal",
      decimals: 3,
      description:
        "Cierre sobre valor por acción: arriba de 1 el precio pide más que el valor base.",
      unit: "ratio",
      kind: "computed",
      sources: [...RUN, ...MARKET],
    }),
    field({
      name: "comparisonGap",
      type: "text",
      description:
        "Por qué no hay price/value (sin cierre, otra moneda, split…).",
      unit: null,
      kind: "computed",
      sources: [...RUN, ...MARKET],
      groupable: true,
    }),
  ],
};

export function companyRows(reading: ValuedCompaniesReading): Row[] {
  return reading.companies
    .filter((company) => company.ticker !== null)
    .map((company) => ({
      ref: companyRef(company.ticker!),
      ticker: company.ticker,
      legalName: company.legalName,
      method: company.method,
      status: company.status,
      experimental: company.review.experimentalModel !== null,
      requiresReview: company.review.reviewChecks.length > 0,
      asOf: company.asOf,
      currency: company.currency,
      valuePerShare: decimalCell(company.valuePerShare),
      close: decimalCell(company.close?.close),
      closeCurrency: company.close?.currency ?? null,
      closeDate: company.close?.marketDate ?? null,
      priceToValue: decimalCell(company.priceToValue),
      comparisonGap: company.comparisonGap,
    }));
}

/** Una tasa guardada como fracción, en por ciento con dos decimales. */
const pct = (value: string | null | undefined) => {
  const number = decimalCell(value);
  return number === null ? null : (number * 100).toFixed(2);
};
const money = (value: string | null | undefined, decimals = 2) => {
  const number = decimalCell(value);
  return number === null ? null : number.toFixed(decimals);
};

/** Lo que cambia cómo leer una corrida, en códigos que la guía explica. */
export function companyWarnings(
  reading: Extract<ValuationResultReading, { state: "run" | "financial_run" }>,
): string[] {
  const review = reviewOfRun(reading.run);
  const warnings: string[] = [];
  if (reading.run.status === "rejected") warnings.push("rejected_run");
  if (review.experimentalModel !== null) warnings.push("experimental_model");
  if (review.reviewChecks.length > 0) warnings.push("requires_review");
  if (reading.newerGap !== null) warnings.push("newer_job_without_run");
  if (
    reading.state === "run" &&
    reading.market.comparison.status !== "compared"
  )
    warnings.push(`no_price_comparison:${reading.market.comparison.reason}`);
  return warnings;
}

function fcffAssumptions(run: ValuationRun) {
  const { input } = run;
  const derived = input.costOfCapital.derived;
  return {
    units: "Tasas en por ciento; montos en la moneda de la corrida.",
    baseRevenue: {
      amount: money(input.baseRevenue.value, 0),
      currency: input.baseRevenue.currency,
    },
    periods: {
      columns: [
        "year",
        "periodEnd",
        "revenueGrowthPct",
        "ebitMarginPct",
        "taxRatePct",
        "waccPct",
        "reinvestment",
      ],
      rows: input.periods.map((period) => [
        period.periodIndex,
        period.periodEnd,
        pct(period.revenueGrowth),
        pct(period.ebitMargin),
        pct(period.taxRate),
        pct(period.wacc),
        period.reinvestment.convention === "sales_to_capital"
          ? `sales_to_capital ${money(period.reinvestment.salesToCapital)}`
          : `return_on_capital ${pct(period.reinvestment.returnOnCapital)} %`,
      ]),
    },
    terminal: {
      growthPct: pct(input.terminal.growth),
      ebitMarginPct: pct(input.terminal.ebitMargin),
      taxRatePct: pct(input.terminal.taxRate),
      waccPct: pct(input.terminal.wacc),
      returnOnCapitalPct: pct(input.terminal.returnOnCapital),
    },
    costOfCapital: {
      riskFreePct: pct(derived.riskFree),
      leveredBeta: money(derived.leveredBeta, 3),
      costOfEquityPct: pct(derived.costOfEquity),
      syntheticRating: derived.syntheticRating,
      afterTaxCostOfDebtPct: pct(derived.afterTaxCostOfDebt),
      equityWeightPct: pct(derived.equityWeight),
      waccPct: pct(derived.wacc),
      terminalWaccPct: pct(derived.terminalWacc),
    },
    industry: input.qualitativeDecisions?.industry ?? null,
  };
}

/** `get_record` de una empresa en la vista pedida. */
export function companyRecord(
  reading: ValuationResultReading,
  view: "summary" | "full" | "evidence",
  registry: readonly SourceRegistryEntry[],
) {
  const ref = companyRef(reading.ticker);
  if (view === "evidence")
    return { ref, view, ...projectValuationResult(reading, registry) };

  if (reading.state === "not_requested")
    return { ref, view, state: reading.state, reason: "no_completed_job" };
  if (reading.state === "no_run")
    return {
      ref,
      view,
      state: reading.state,
      gap: reading.latest.gap,
      snapshotGap: reading.latest.snapshotGap,
    };
  if (reading.state === "unsupported_run")
    return { ref, view, state: reading.state, reason: "method_not_read" };

  const { run } = reading;
  const value =
    reading.state === "run"
      ? ((run as ValuationRun).result?.valuePerShare ?? null)
      : (reading.run.result?.base.valuePerShare ?? null);
  const scenarios =
    reading.state === "run"
      ? ((run as ValuationRun).result?.scenarios ?? null)
      : (reading.run.result?.scenarios ?? null);

  const valuation = gate(RUN, registry, () => ({
    method: run.method,
    status: run.status,
    asOf: run.asOf,
    currency: run.currency,
    valuePerShare: money(value),
    bearValuePerShare: money(scenarios?.bear.valuePerShare),
    bullValuePerShare: money(scenarios?.bull.valuePerShare),
    failure:
      run.failure === null
        ? null
        : { code: run.failure.code, message: run.failure.message },
  }));

  const market = gate(MARKET, registry, () => {
    if (reading.state === "financial_run")
      return {
        close: money(reading.market.close?.close),
        closeDate: reading.market.close?.marketDate ?? null,
        priceToValue: money(reading.market.priceToValue, 3),
        reason: reading.market.reason,
      };
    const { comparison, implied } = reading.market;
    const verdict = valuationVerdict({
      comparison,
      scenarios: reading.run.result?.scenarios ?? null,
    });
    return {
      close: money(comparison.price?.close),
      closeDate: comparison.price?.marketDate ?? null,
      priceToValue:
        comparison.status === "compared"
          ? money(comparison.priceToValue, 3)
          : null,
      reason: comparison.status === "compared" ? null : comparison.reason,
      zone: verdict.status === "placed" ? verdict.zone : null,
      ...(view === "full"
        ? {
            impliedByPrice:
              implied.status === "computed"
                ? implied.readings.map((item) => ({
                    driver: item.driver,
                    status: item.status,
                    ...(item.status === "solved"
                      ? { impliedPct: pct(item.implied) }
                      : {}),
                  }))
                : { status: implied.status },
          }
        : {}),
    };
  });

  const base = {
    ref,
    view,
    state: reading.state,
    ticker: reading.ticker,
    legalName: reading.subject?.legalName ?? null,
    warnings: companyWarnings(reading),
    valuation,
    market,
  };
  if (view === "summary") return base;

  return {
    ...base,
    assumptions:
      reading.state === "run"
        ? gate(RUN, registry, () => fcffAssumptions(reading.run))
        : { withheld: null, note: "excess_return: sin DCF; ver evidence" },
    cedear: gate([...VALUATION_CEDEAR_SOURCES], registry, () =>
      reading.cedear.status === "program"
        ? {
            programs: reading.cedear.programs.map((program) => ({
              bymaSymbol: program.bymaSymbol,
              ratio: program.ratio,
              valuePerCedearUsd:
                program.equivalent.status === "computed"
                  ? money(program.equivalent.value)
                  : null,
            })),
          }
        : { status: reading.cedear.status, reason: reading.cedear.reason },
    ),
  };
}
