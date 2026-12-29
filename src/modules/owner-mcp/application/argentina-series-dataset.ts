import type { ArgentinaDashboard } from "@/modules/argentina-dashboard/application/load-argentina-dashboard";
import type { SourceRegistryEntry } from "@/modules/ingestion/domain/source-registry-entry";

import {
  datasetField as field,
  decimalCell,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import {
  withheldSources,
  type WithheldSource,
} from "../domain/owner-assistant-rights";

/**
 * El dataset `argentina_series`: las series de `/argentina`
 * (`loadArgentinaDashboard`), una fila por serie y fecha, leídas al mismo
 * corte que la página. Las diarias van día por día cinco años; su versión
 * `_month` es el cierre de cada mes desde el comienzo. Una serie cuya fuente
 * no admite `ownerAssistant` no sale y se nombra (`withheld`).
 */
export type ArgentinaSeriesPoint = {
  readonly on: string;
  readonly value: string | number | null;
};

export type ArgentinaSeriesReading = {
  readonly readAt: string;
  readonly series: readonly {
    readonly id: string;
    readonly points: readonly ArgentinaSeriesPoint[];
  }[];
};

type Declared = {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly frequency: "daily" | "monthly" | "annual";
  readonly sources: readonly string[];
};

const BCRA = ["bcra-monetarias-v4"];
const CCL = ["yahoo-finance", "bcra-monetarias-v4"];
const SOY = ["bcr-cac-pizarra", "bna-fx", "yahoo-finance"];

/** Las series que el asistente puede pedir, con su unidad y su fuente. */
export const ARGENTINA_SERIES: readonly Declared[] = [
  {
    id: "usd_official",
    label: "Dólar mayorista (BCRA, Com. A 3500)",
    unit: "ARS por USD",
    frequency: "daily",
    sources: BCRA,
  },
  {
    id: "usd_official_month",
    label: "Dólar mayorista, cierre de mes",
    unit: "ARS por USD",
    frequency: "monthly",
    sources: BCRA,
  },
  {
    id: "usd_ccl",
    label: "CCL implícito en ADR (mediana de pares)",
    unit: "ARS por USD",
    frequency: "daily",
    sources: CCL,
  },
  {
    id: "usd_ccl_month",
    label: "CCL implícito, cierre de mes",
    unit: "ARS por USD",
    frequency: "monthly",
    sources: CCL,
  },
  {
    id: "fx_gap",
    label: "Brecha CCL contra mayorista",
    unit: "%",
    frequency: "daily",
    sources: CCL,
  },
  {
    id: "fx_gap_month",
    label: "Brecha CCL, cierre de mes",
    unit: "%",
    frequency: "monthly",
    sources: CCL,
  },
  {
    id: "band_low",
    label: "Banda cambiaria, piso",
    unit: "ARS por USD",
    frequency: "daily",
    sources: BCRA,
  },
  {
    id: "band_high",
    label: "Banda cambiaria, techo",
    unit: "ARS por USD",
    frequency: "daily",
    sources: BCRA,
  },
  {
    id: "reserves",
    label: "Reservas internacionales brutas",
    unit: "millones de USD",
    frequency: "daily",
    sources: BCRA,
  },
  {
    id: "reserves_month",
    label: "Reservas, cierre de mes",
    unit: "millones de USD",
    frequency: "monthly",
    sources: BCRA,
  },
  {
    id: "inflation_monthly",
    label: "Inflación mensual (IPC)",
    unit: "%",
    frequency: "monthly",
    sources: BCRA,
  },
  {
    id: "inflation_annual",
    label: "Inflación interanual (IPC)",
    unit: "%",
    frequency: "monthly",
    sources: BCRA,
  },
  {
    id: "emae_sa",
    label: "EMAE desestacionalizado",
    unit: "índice 2004=100",
    frequency: "monthly",
    sources: ["indec-api"],
  },
  {
    id: "emae_trend",
    label: "EMAE tendencia-ciclo",
    unit: "índice 2004=100",
    frequency: "monthly",
    sources: ["indec-api"],
  },
  {
    id: "exports_goods",
    label: "Exportaciones de bienes",
    unit: "millones de USD",
    frequency: "monthly",
    sources: ["argentina-series-tiempo"],
  },
  {
    id: "imports_goods",
    label: "Importaciones de bienes",
    unit: "millones de USD",
    frequency: "monthly",
    sources: ["argentina-series-tiempo"],
  },
  {
    id: "trade_balance",
    label: "Saldo comercial de bienes",
    unit: "millones de USD",
    frequency: "monthly",
    sources: ["argentina-series-tiempo"],
  },
  {
    id: "fiscal_primary_gdp",
    label: "Resultado primario sobre PIB (año completo)",
    unit: "% del PIB",
    frequency: "annual",
    sources: ["argentina-series-tiempo"],
  },
  {
    id: "fiscal_interest_gdp",
    label: "Intereses netos sobre PIB (año completo)",
    unit: "% del PIB",
    frequency: "annual",
    sources: ["argentina-series-tiempo"],
  },
  {
    id: "itcrm",
    label: "Tipo de cambio real multilateral (ITCRM)",
    unit: "índice del BCRA",
    frequency: "daily",
    sources: ["bcra-itcrm-xlsx"],
  },
  {
    id: "country_risk",
    label: "Riesgo país (EMBI, J.P. Morgan vía Ámbito)",
    unit: "puntos básicos",
    frequency: "daily",
    sources: ["ambito-riesgo-pais"],
  },
  {
    id: "country_risk_month",
    label: "Riesgo país, cierre de mes",
    unit: "puntos básicos",
    frequency: "monthly",
    sources: ["ambito-riesgo-pais"],
  },
  {
    id: "soy_rosario_usd",
    label: "Soja, pizarra Rosario en dólares BNA",
    unit: "USD por tonelada",
    frequency: "daily",
    sources: SOY,
  },
  {
    id: "soy_chicago_usd",
    label: "Soja, Chicago (ZS=F)",
    unit: "USD por tonelada",
    frequency: "daily",
    sources: SOY,
  },
  {
    id: "soy_gap",
    label: "Brecha Rosario–Chicago al dólar oficial",
    unit: "%",
    frequency: "daily",
    sources: SOY,
  },
  {
    id: "soy_gap_effective",
    label: "Brecha Rosario–Chicago al dólar del exportador",
    unit: "%",
    frequency: "daily",
    sources: [...SOY, "bcra-monetarias-v4"],
  },
];

const SERIES_IDS = ARGENTINA_SERIES.map((series) => series.id);
const ALL_SOURCES = [
  ...new Set(ARGENTINA_SERIES.flatMap((series) => series.sources)),
].sort();

export const ARGENTINA_SERIES_DATASET: DatasetSpec = {
  name: "argentina_series",
  rowIs: "un punto de una serie de Argentina: serie y fecha",
  description:
    "Las series de /argentina al corte de la página: dólar mayorista y CCL con su brecha, banda, reservas, inflación, EMAE, comercio, resultado fiscal sobre PIB, ITCRM y soja. Se pide con series y un rango de date; get_guide dataset:argentina_series lista las series con su unidad.",
  guide: "dataset:argentina_series",
  defaultFields: ["series", "date", "value", "unit"],
  requiredFilters: ["series", "date"],
  defaultOrder: { field: "date", direction: "asc" },
  fields: [
    field({
      name: "series",
      type: "enum",
      values: SERIES_IDS,
      description: "Id de la serie (eq o in). Obligatorio.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "label",
      type: "text",
      description: "Nombre de la serie.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "frequency",
      type: "enum",
      values: ["daily", "monthly", "annual"],
      description:
        "daily: cada publicación; monthly: un punto por mes (primer día del mes); annual: el año, fechado el 1 de enero.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "date",
      type: "date",
      description:
        "Fecha del punto. Obligatorio un rango (gte/lte) o una fecha: nunca toda la historia de una vez.",
      unit: null,
      kind: "reported",
      sources: [],
    }),
    field({
      name: "value",
      type: "decimal",
      decimals: 2,
      description:
        "Valor como lo publicó la fuente o lo calculó la página; null sin dato. Su unidad está en unit.",
      unit: "unit:unit",
      kind: "reported",
      sources: [],
    }),
    field({
      name: "unit",
      type: "text",
      description: "Unidad del valor.",
      unit: null,
      kind: "reported",
      sources: [],
      groupable: true,
    }),
    field({
      name: "sources",
      type: "text",
      description: `Fuentes de la serie, separadas por comas (${ALL_SOURCES.join(", ")}).`,
      unit: null,
      kind: "reported",
      sources: [],
      filterable: false,
    }),
  ],
};

const asPercent = (fraction: string | null) =>
  fraction === null ? null : Number(fraction) * 100;

const comparison = (
  value: { status: "computed"; value: string } | { status: "unavailable" },
) => (value.status === "computed" ? value.value : null);

/**
 * Las series de la página, con los mismos puntos que dibuja. El dólar oficial y
 * las bandas salen los días con cotización oficial: uno en que sólo operó el
 * CCL no es un punto suyo, y así no dependen de haberlo leído (`F15-28`).
 */
export function argentinaSeriesOf(
  dashboard: ArgentinaDashboard,
): ArgentinaSeriesReading {
  const { dollar, monetary, activity, external, fiscal, soy, countryRisk } =
    dashboard;
  const quoted = dollar.days.filter((day) => day.official !== null);
  const year = (value: number) => `${value}-01-01`;
  const points: Record<string, readonly ArgentinaSeriesPoint[]> = {
    usd_official: quoted.map((d) => ({ on: d.on, value: d.official })),
    usd_official_month: dollar.months
      .filter((m) => m.official !== null)
      .map((m) => ({ on: m.on, value: m.official })),
    usd_ccl: dollar.days.map((d) => ({ on: d.on, value: d.ccl })),
    usd_ccl_month: dollar.months.map((m) => ({ on: m.on, value: m.ccl })),
    fx_gap: dollar.days.map((d) => ({ on: d.on, value: asPercent(d.gap) })),
    fx_gap_month: dollar.months.map((m) => ({
      on: m.on,
      value: asPercent(m.gap),
    })),
    band_low: quoted.map((d) => ({ on: d.on, value: d.bandLow })),
    band_high: quoted.map((d) => ({ on: d.on, value: d.bandHigh })),
    reserves: monetary.reserves,
    reserves_month: monetary.reserveMonths,
    inflation_monthly: monetary.monthlyInflation,
    inflation_annual: monetary.annualInflationSeries,
    emae_sa: activity.seasonallyAdjusted,
    emae_trend: activity.trend,
    exports_goods: external.months.map((m) => ({ on: m.on, value: m.exports })),
    imports_goods: external.months.map((m) => ({ on: m.on, value: m.imports })),
    trade_balance: external.months.map((m) => ({
      on: m.on,
      value: comparison(m.balance),
    })),
    fiscal_primary_gdp: fiscal.years.map((y) => ({
      on: year(y.year),
      value: comparison(y.primary),
    })),
    fiscal_interest_gdp: fiscal.years.map((y) => ({
      on: year(y.year),
      value: comparison(y.interest),
    })),
    itcrm: dashboard.itcrm.days,
    country_risk: countryRisk.days,
    country_risk_month: countryRisk.months,
    soy_rosario_usd: soy.days.map((d) => ({ on: d.on, value: d.rosarioUsd })),
    soy_chicago_usd: soy.days.map((d) => ({ on: d.on, value: d.chicagoUsd })),
    soy_gap: soy.days.map((d) => ({ on: d.on, value: d.basis })),
    soy_gap_effective: soy.days.map((d) => ({
      on: d.on,
      value: d.effectiveBasis,
    })),
  };
  return {
    readAt: dashboard.readAt,
    series: ARGENTINA_SERIES.map((series) => ({
      id: series.id,
      points: points[series.id] ?? [],
    })),
  };
}

/** Las series pedidas que se pueden leer: una retenida no se lee de la base. */
export function readableArgentinaSeries(
  wanted: ReadonlySet<string> | null,
  registry: readonly SourceRegistryEntry[],
): string[] {
  return ARGENTINA_SERIES.filter(
    (series) =>
      (wanted === null || wanted.has(series.id)) &&
      withheldSources(series.sources, registry).length === 0,
  ).map((series) => series.id);
}

/** Las filas que el asistente puede leer y las series que se retienen. */
export function argentinaRows(
  reading: ArgentinaSeriesReading,
  wanted: ReadonlySet<string> | null,
  registry: readonly SourceRegistryEntry[],
): {
  readonly rows: Row[];
  readonly withheld: {
    readonly series: string;
    readonly sources: WithheldSource[];
  }[];
} {
  const rows: Row[] = [];
  const withheld: { series: string; sources: WithheldSource[] }[] = [];
  for (const declared of ARGENTINA_SERIES) {
    if (wanted !== null && !wanted.has(declared.id)) continue;
    const blocked = withheldSources(declared.sources, registry);
    if (blocked.length > 0) {
      withheld.push({ series: declared.id, sources: blocked });
      continue;
    }
    const series = reading.series.find((item) => item.id === declared.id);
    for (const point of series?.points ?? [])
      rows.push({
        series: declared.id,
        label: declared.label,
        frequency: declared.frequency,
        date: point.on,
        value: decimalCell(point.value),
        unit: declared.unit,
        sources: declared.sources.join(","),
      });
  }
  return { rows, withheld };
}

/** Para la guía: cada serie con su unidad, frecuencia y fuente. */
export function argentinaSeriesGuide(registry: readonly SourceRegistryEntry[]) {
  return ARGENTINA_SERIES.map((series) => {
    const blocked = withheldSources(series.sources, registry);
    return {
      series: series.id,
      label: series.label,
      unit: series.unit,
      frequency: series.frequency,
      sources: series.sources,
      ...(blocked.length > 0 ? { withheld: blocked } : {}),
    };
  });
}
