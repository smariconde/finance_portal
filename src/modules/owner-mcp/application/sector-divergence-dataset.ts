import type {
  DivergenceHorizon,
  SectorDivergenceMatrix,
} from "@/modules/divergences/application/sector-divergence-matrix";
import type { Growth } from "@/modules/divergences/domain/divergence-views";

import {
  datasetField as field,
  decimalCell,
  type DatasetSpec,
  type FieldSpec,
  type Row,
} from "../domain/dataset-catalog";
import { companyRef } from "../domain/record-ref";
import { SECTOR_CODES } from "./sector-risk-dataset";

/**
 * El dataset `sector_divergence`: la matriz de
 * `/sectores/[sector]/divergencias` (`divergence-views-1.1.0`), una fila por
 * security y horizonte (2 o 5 años fiscales). Cada crecimiento es un CAGR
 * entre extremos estrictamente positivos; si no, `null` con su motivo.
 */
const FUNDAMENTALS = ["sec-edgar"];
const MARKET = ["yahoo-finance", "sec-edgar"];
const POPULATION = ["datahub-sp500-pddl", "sec-edgar"];

const growthField = (
  name: string,
  description: string,
  sources: readonly string[],
): FieldSpec[] => [
  field({
    name: `${name}CagrPct`,
    type: "decimal",
    decimals: 2,
    description: `${description} CAGR entre los dos cierres fiscales; null con ${name}Reason.`,
    unit: "%",
    kind: "computed",
    sources,
  }),
  field({
    name: `${name}Reason`,
    type: "text",
    description:
      "Por qué no hay CAGR: no_comparable_year, missing_input, split_basis_unreconciled o non_positive_endpoint.",
    unit: null,
    kind: "computed",
    sources,
    groupable: true,
  }),
];

export const SECTOR_DIVERGENCE_DATASET: DatasetSpec = {
  name: "sector_divergence",
  rowIs: "una security del sector en un horizonte de 2 o 5 años fiscales",
  description:
    "Divergencia entre lo que hizo el valor y lo que hicieron las ganancias: market cap contra EPS diluido (la vista principal), contra net income, y precio contra EPS, con el sesgo por recompras o dilución. Un sector por consulta; sólo lo guardado.",
  guide: "dataset:sector_divergence",
  defaultFields: [
    "ticker",
    "horizonYears",
    "category",
    "marketCapCagrPct",
    "dilutedEpsCagrPct",
    "gapPp",
    "shareCountBiasPp",
    "marketCapLatestUsd",
  ],
  requiredFilters: ["sector"],
  defaultOrder: { field: "gapPp", direction: "desc" },
  fields: [
    field({
      name: "sector",
      type: "enum",
      values: SECTOR_CODES,
      description: "Código del sector. Obligatorio, con eq.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "ref",
      type: "ref",
      description: "company:<ticker>.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "ticker",
      type: "text",
      description: "Ticker al corte.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "issuerName",
      type: "text",
      description: "Emisor.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "cedear",
      type: "boolean",
      description: "Tiene programa CEDEAR al corte.",
      unit: null,
      kind: "reported",
      sources: ["comafi-cedear", "caja-valores-cedear"],
      groupable: true,
    }),
    field({
      name: "horizonYears",
      type: "integer",
      description: "2 o 5: años fiscales entre los dos cierres.",
      unit: "años",
      kind: "computed",
      sources: FUNDAMENTALS,
      groupable: true,
    }),
    field({
      name: "earlierFiscalYearEnd",
      type: "date",
      description: "Cierre fiscal de partida; null sin año comparable.",
      unit: null,
      kind: "reported",
      sources: FUNDAMENTALS,
    }),
    field({
      name: "latestFiscalYearEnd",
      type: "date",
      description: "Último cierre fiscal guardado.",
      unit: null,
      kind: "reported",
      sources: FUNDAMENTALS,
    }),
    field({
      name: "category",
      type: "enum",
      values: [
        "comparable",
        "earnings_turned_positive",
        "earnings_turned_non_positive",
        "earnings_non_positive",
        "unavailable",
      ],
      description:
        "La vista principal según el lado de las ganancias: sólo comparable tiene brecha.",
      unit: null,
      kind: "computed",
      sources: FUNDAMENTALS,
      groupable: true,
    }),
    ...growthField("marketCap", "Market cap:", MARKET),
    ...growthField("dilutedEps", "EPS diluido:", FUNDAMENTALS),
    ...growthField("netIncome", "Net income:", FUNDAMENTALS),
    ...growthField("price", "Precio:", MARKET),
    field({
      name: "gapPp",
      type: "decimal",
      decimals: 2,
      description:
        "Brecha de la vista principal: CAGR del market cap menos CAGR del EPS diluido, en puntos. Positiva: el valor creció más que las ganancias.",
      unit: "pp",
      kind: "computed",
      sources: MARKET,
    }),
    field({
      name: "perShareGapPp",
      type: "decimal",
      decimals: 2,
      description: "La brecha por acción: la principal menos el sesgo.",
      unit: "pp",
      kind: "computed",
      sources: MARKET,
    }),
    field({
      name: "shareCountBiasPp",
      type: "decimal",
      decimals: 2,
      description:
        "CAGR del precio menos el del market cap: positivo por recompras, negativo por dilución.",
      unit: "pp",
      kind: "computed",
      sources: MARKET,
    }),
    field({
      name: "biasMarked",
      type: "boolean",
      description:
        "El sesgo supera 2 pp en valor absoluto (decisión del owner).",
      unit: null,
      kind: "computed",
      sources: MARKET,
      groupable: true,
    }),
    field({
      name: "marketCapBasis",
      type: "enum",
      values: ["shares_outstanding_at_close", "weighted_diluted_shares"],
      description:
        "Con qué acciones se midió el market cap en los dos extremos.",
      unit: null,
      kind: "computed",
      sources: FUNDAMENTALS,
      groupable: true,
    }),
    field({
      name: "marketCapLatestUsd",
      type: "decimal",
      decimals: 0,
      description: "Market cap al último cierre fiscal, en dólares.",
      unit: "USD",
      kind: "computed",
      sources: MARKET,
    }),
    field({
      name: "missing",
      type: "text",
      description: "Lo que falta en algún extremo, separado por comas.",
      unit: null,
      kind: "computed",
      sources: FUNDAMENTALS,
    }),
  ],
};

function growthCells(name: string, growth: Growth) {
  return {
    [`${name}CagrPct`]: decimalCell(growth.value),
    [`${name}Reason`]: growth.reason,
  };
}

function horizonRow(
  matrix: SectorDivergenceMatrix,
  row: SectorDivergenceMatrix["rows"][number],
  horizon: DivergenceHorizon,
): Row {
  const { views } = horizon;
  return {
    sector: matrix.sectorCode,
    ref: row.ticker === null ? null : companyRef(row.ticker),
    ticker: row.ticker,
    issuerName: row.issuerName,
    cedear: row.cedear,
    horizonYears: views.horizonYears,
    earlierFiscalYearEnd: horizon.earlierFiscalYearEnd,
    latestFiscalYearEnd: horizon.latestFiscalYearEnd,
    category: views.fundamental.category,
    ...growthCells("marketCap", views.growth.marketCap),
    ...growthCells("dilutedEps", views.growth.dilutedEps),
    ...growthCells("netIncome", views.growth.netIncome),
    ...growthCells("price", views.growth.price),
    gapPp: decimalCell(views.fundamental.gapPp),
    perShareGapPp: decimalCell(views.fundamental.perShareGapPp),
    shareCountBiasPp: decimalCell(views.fundamental.shareCountBiasPp),
    biasMarked: views.fundamental.biasMarked,
    marketCapBasis: views.marketCapBasis,
    marketCapLatestUsd: decimalCell(views.marketCap.latest),
    missing: horizon.missing.length === 0 ? null : horizon.missing.join(","),
  };
}

export function sectorDivergenceRows(matrix: SectorDivergenceMatrix): Row[] {
  return matrix.rows.flatMap((row) => [
    horizonRow(matrix, row, row.twoYears),
    horizonRow(matrix, row, row.fiveYears),
  ]);
}

export function sectorDivergenceContext(matrix: SectorDivergenceMatrix) {
  return {
    sector: matrix.sectorCode,
    knownAt: matrix.knownAt,
    version: matrix.version,
    coverage: matrix.coverage,
  };
}
