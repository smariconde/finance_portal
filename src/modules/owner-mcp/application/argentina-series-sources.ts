import {
  DASHBOARD_BCRA_VARIABLES,
  type ArgentinaDashboardDependencies,
} from "@/modules/argentina-dashboard/application/load-argentina-dashboard";
import {
  bcraSeriesKey,
  type BcraVariableId,
} from "@/modules/macro-series/domain/bcra-monetary-source";
import { DECLARED_COUNTRY_RISK } from "@/modules/macro-series/domain/declared-country-risk";
import { DECLARED_ITCRM } from "@/modules/macro-series/domain/declared-argentina-indicators";

/**
 * Qué lee de la base cada serie de `argentina_series` (`F15-28`, ADR 0090): el
 * MCP cargaba `/argentina` entera, hasta 20 MB en frío, para responder una.
 * La cuenta sigue siendo la de la página; lo que la serie pedida no usa se le
 * entrega vacío, sin ir a la base.
 */
export type SeriesNeeds = {
  readonly indicators?: readonly string[];
  readonly bcra?: readonly BcraVariableId[];
  readonly ccl?: true;
};

const { wholesaleUsd, bandLow, bandHigh, reserves } = DASHBOARD_BCRA_VARIABLES;
const { monthlyInflation, annualInflation } = DASHBOARD_BCRA_VARIABLES;

const CCL: SeriesNeeds = { bcra: [wholesaleUsd], ccl: true };
const TRADE: SeriesNeeds = { indicators: ["exports_goods", "imports_goods"] };
const FISCAL: SeriesNeeds = {
  indicators: [
    "fiscal_primary_result",
    "fiscal_net_interest",
    "gdp_nominal_annual",
  ],
};
const SOY: SeriesNeeds = {
  indicators: [
    "soy_rosario_pizarra",
    "usd_bna_divisas_buyer",
    "soy_cbot_front",
  ],
};

export const ARGENTINA_SERIES_NEEDS: Readonly<Record<string, SeriesNeeds>> = {
  usd_official: { bcra: [wholesaleUsd] },
  usd_official_month: { bcra: [wholesaleUsd] },
  usd_ccl: CCL,
  usd_ccl_month: CCL,
  fx_gap: CCL,
  fx_gap_month: CCL,
  band_low: { bcra: [wholesaleUsd, bandLow] },
  band_high: { bcra: [wholesaleUsd, bandHigh] },
  reserves: { bcra: [reserves] },
  reserves_month: { bcra: [reserves] },
  inflation_monthly: { bcra: [monthlyInflation] },
  inflation_annual: { bcra: [annualInflation] },
  emae_sa: { indicators: ["emae_sa"] },
  emae_trend: { indicators: ["emae_trend"] },
  exports_goods: TRADE,
  imports_goods: TRADE,
  trade_balance: TRADE,
  fiscal_primary_gdp: FISCAL,
  fiscal_interest_gdp: FISCAL,
  itcrm: { indicators: [DECLARED_ITCRM.id] },
  country_risk: { indicators: [DECLARED_COUNTRY_RISK.id] },
  country_risk_month: { indicators: [DECLARED_COUNTRY_RISK.id] },
  soy_rosario_usd: SOY,
  soy_chicago_usd: SOY,
  soy_gap: SOY,
  soy_gap_effective: { ...SOY, ccl: true },
};

/** Las mismas dependencias, que sólo van a la base por lo que esas series usan. */
export function narrowArgentinaSources(
  sources: ArgentinaDashboardDependencies,
  series: readonly string[],
): ArgentinaDashboardDependencies {
  const needs = series.map((id) => {
    const found = ARGENTINA_SERIES_NEEDS[id];
    if (found === undefined) throw new Error(`series_not_declared: ${id}`);
    return found;
  });
  const indicators = new Set(needs.flatMap((need) => need.indicators ?? []));
  const bcra = new Set(
    needs.flatMap((need) => (need.bcra ?? []).map((id) => bcraSeriesKey(id))),
  );
  const ccl = needs.some((need) => need.ccl === true);

  return {
    now: sources.now,
    indicators: {
      allObservationsOf: async (ids) => {
        const wanted = ids.filter((id) => indicators.has(id));
        return wanted.length === 0
          ? new Map()
          : sources.indicators.allObservationsOf(wanted);
      },
      chartObservations: async (input) =>
        indicators.has(input.indicatorId)
          ? sources.indicators.chartObservations(input)
          : [],
    },
    macro: {
      listSeriesDefinitions: async (key) =>
        bcra.has(key) ? sources.macro.listSeriesDefinitions(key) : [],
      listObservations: async (key) =>
        bcra.has(key) ? sources.macro.listObservations(key) : [],
    },
    adrPairs: {
      listLegCloses: async (...args) =>
        ccl ? sources.adrPairs.listLegCloses(...args) : [],
    },
  };
}
