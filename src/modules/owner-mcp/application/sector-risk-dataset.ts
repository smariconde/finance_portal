import { listSectors } from "@/modules/classification/domain/sector-taxonomy";
import type { SectorRiskMatrixReading } from "@/modules/metrics/application/load-sector-risk-matrix";
import type { CedearMark } from "@/modules/metrics/domain/sector-risk-matrix";
import type { SortinoResult } from "@/modules/metrics/domain/sortino";

import {
  datasetField as field,
  decimalCell,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import { companyRef } from "../domain/record-ref";

/**
 * El dataset `sector_risk`: la matriz de `/sectores/[sector]`
 * (`loadSectorRiskMatrix`), una fila por security del sector más la
 * referencia `^SP500TR`, al último cierre guardado. Se lee de a un sector:
 * cada lectura trae cinco años de precios (ADR 0090).
 */
const PRICES = ["yahoo-finance"];
const POPULATION = ["datahub-sp500-pddl", "sec-edgar"];
const CEDEARS = ["comafi-cedear", "caja-valores-cedear"];

export const SECTOR_CODES = listSectors().map((sector) => sector.code);

export const SECTOR_RISK_DATASET: DatasetSpec = {
  name: "sector_risk",
  rowIs: "una security del sector, o la referencia, en la matriz de riesgo",
  description:
    "Sortino a 2 y 5 años sobre retorno total (mar 0, diario, k 252) de cada security de un sector contra ^SP500TR, su cuadrante y su distancia a la referencia, con CEDEAR. Un sector por consulta.",
  guide: "dataset:sector_risk",
  defaultFields: [
    "ticker",
    "issuerName",
    "isReference",
    "sortino2y",
    "sortino5y",
    "quadrant",
    "cedear",
  ],
  requiredFilters: ["sector"],
  defaultOrder: { field: "sortino5y", direction: "desc" },
  fields: [
    field({
      name: "sector",
      type: "enum",
      values: SECTOR_CODES,
      description:
        "Código del sector (taxonomía sp500-wikipedia-gics-sector). Obligatorio, con eq.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "ref",
      type: "ref",
      description: "company:<ticker>; abre la valuación si la hay.",
      unit: null,
      kind: "reported",
      sources: POPULATION,
    }),
    field({
      name: "ticker",
      type: "text",
      description: "Ticker al as_of; la referencia es ^SP500TR.",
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
      name: "isReference",
      type: "boolean",
      description: "La fila es la referencia ^SP500TR, no una empresa.",
      unit: null,
      kind: "reported",
      sources: PRICES,
    }),
    field({
      name: "asOf",
      type: "date",
      description: "Cierre de la referencia al que se leyó todo.",
      unit: null,
      kind: "reported",
      sources: PRICES,
    }),
    field({
      name: "sortino2y",
      type: "decimal",
      decimals: 3,
      description:
        "Sortino a 2 años (sortino-1.0.0); null con sortino2yReason.",
      unit: "ratio",
      kind: "computed",
      sources: PRICES,
    }),
    field({
      name: "sortino2yReason",
      type: "text",
      description:
        "Por qué no hay Sortino a 2 años: insufficient_history, no_close_at_as_of, missing_period, no_downside_observations, …",
      unit: null,
      kind: "computed",
      sources: PRICES,
      groupable: true,
    }),
    field({
      name: "sortino5y",
      type: "decimal",
      decimals: 3,
      description: "Sortino a 5 años; null con sortino5yReason.",
      unit: "ratio",
      kind: "computed",
      sources: PRICES,
    }),
    field({
      name: "sortino5yReason",
      type: "text",
      description: "Por qué no hay Sortino a 5 años.",
      unit: null,
      kind: "computed",
      sources: PRICES,
      groupable: true,
    }),
    field({
      name: "quadrant",
      type: "enum",
      values: ["beats_both", "beats_2y_only", "beats_5y_only", "beats_neither"],
      description:
        "Contra la referencia en las dos ventanas; null si falta alguna de las cuatro.",
      unit: null,
      kind: "computed",
      sources: PRICES,
      groupable: true,
    }),
    field({
      name: "distance2y",
      type: "decimal",
      decimals: 3,
      description: "Sortino 2 años menos el de la referencia.",
      unit: "ratio",
      kind: "computed",
      sources: PRICES,
    }),
    field({
      name: "distance5y",
      type: "decimal",
      decimals: 3,
      description: "Sortino 5 años menos el de la referencia.",
      unit: "ratio",
      kind: "computed",
      sources: PRICES,
    }),
    field({
      name: "cedear",
      type: "enum",
      values: ["active", "suspended", "terminated", "unknown", "none_known"],
      description:
        "Estado del programa CEDEAR al as_of; none_known no es «sin CEDEAR» si el registro no tenía captura (cedearReason).",
      unit: null,
      kind: "reported",
      sources: CEDEARS,
      groupable: true,
    }),
    field({
      name: "cedearRatio",
      type: "text",
      description: "Ratio CEDEAR:subyacente, como 20:1; null sin uno conocido.",
      unit: null,
      kind: "reported",
      sources: CEDEARS,
    }),
  ],
};

const valueOf = (result: SortinoResult) =>
  result.status === "computed" ? decimalCell(result.value) : null;
const reasonOf = (result: SortinoResult) =>
  result.status === "null" ? result.reason : null;

function cedearCells(mark: CedearMark) {
  if (mark.status === "none_known")
    return { cedear: "none_known", cedearRatio: null };
  return {
    cedear: mark.programStatus,
    cedearRatio:
      mark.ratio === null
        ? null
        : `${mark.ratio.depositaryUnits}:${mark.ratio.underlyingUnits}`,
  };
}

export function sectorRiskRows(reading: SectorRiskMatrixReading): Row[] {
  const { matrix } = reading;
  const sector = matrix.sector.code;
  const reference: Row = {
    sector,
    ref: null,
    ticker: "^SP500TR",
    issuerName: matrix.reference.label,
    isReference: true,
    asOf: matrix.asOf,
    sortino2y: valueOf(matrix.reference.sortino2y),
    sortino2yReason: reasonOf(matrix.reference.sortino2y),
    sortino5y: valueOf(matrix.reference.sortino5y),
    sortino5yReason: reasonOf(matrix.reference.sortino5y),
    quadrant: null,
    distance2y: null,
    distance5y: null,
    cedear: null,
    cedearRatio: null,
  };
  return [
    reference,
    ...matrix.points.map((point): Row => ({
      sector,
      ref: point.ticker === null ? null : companyRef(point.ticker),
      ticker: point.ticker,
      issuerName: point.issuerName,
      isReference: false,
      asOf: matrix.asOf,
      sortino2y: valueOf(point.sortino2y),
      sortino2yReason: reasonOf(point.sortino2y),
      sortino5y: valueOf(point.sortino5y),
      sortino5yReason: reasonOf(point.sortino5y),
      quadrant: point.quadrant,
      distance2y: decimalCell(point.distanceToReference.window2y),
      distance5y: decimalCell(point.distanceToReference.window5y),
      ...cedearCells(point.cedear),
    })),
  ];
}

/** Lo que la matriz agrega y no es una fila: el ajuste y la calidad. */
export function sectorRiskContext(reading: SectorRiskMatrixReading) {
  return {
    sector: reading.matrix.sector,
    asOf: reading.matrix.asOf,
    formulaVersion: reading.matrix.formulaVersion,
    ruleVersion: reading.matrix.ruleVersion,
    parameters: reading.matrix.parameters,
    fit: reading.matrix.fit,
    unclassifiedInIndex: reading.population.unclassified,
    seriesWithoutRows: reading.seriesWithoutRows,
  };
}
