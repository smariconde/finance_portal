import {
  savingsAge,
  type SavingsPortfolio,
} from "@/modules/savings/domain/savings-portfolio";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";

import type { DatasetSpec, Row } from "../domain/dataset-catalog";
import { EngineError } from "../domain/engine-inputs";

import {
  WEALTH_POSITIONS_DATASET,
  wealthPositionRows,
} from "./wealth-datasets";

/**
 * Los ahorros personales del owner para su asistente (`F17-02`, ADR 0094). Es otra
 * cartera que la familiar: dataset propio, sin titular, y nunca se suman.
 */
export type SavingsReader = () => Promise<SavingsPortfolio | null>;

const SOURCES = ["balanz-ahorros"] as const;
/** La ficha de una emisión es la misma en las dos carteras. */
const SHEET_FIELDS: ReadonlySet<string> = new Set(["issuer", "maturityDate"]);
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  symbol: "Símbolo en BYMA; ARS o USD en un saldo. El cable entra en USD.",
  name: "Cómo lo llama Balanz.",
  valueUsd: "Valor en dólares MEP de Balanz.",
  weightPct: "Parte del total de la cuenta.",
  resultArs:
    "Valor menos el costo que informa Balanz, en pesos. No es el rendimiento; null sin costo.",
  readAt: "Cuándo se leyó la cuenta (ISO).",
};

export const SAVINGS_POSITIONS_DATASET: DatasetSpec = {
  ...WEALTH_POSITIONS_DATASET,
  name: "savings_positions",
  rowIs:
    "lo que el owner tiene de un instrumento en Balanz, o su saldo en una moneda",
  description:
    "Los ahorros personales del owner en Balanz (/ahorros), a largo plazo, en la última lectura: tenencias y saldos (assetClass cash), en dólares MEP y en pesos. Sumar valueUsd da el total. Es una cartera aparte de wealth_positions (familia) y de la cuenta de trading: no las sumes salvo que el owner lo pida.",
  guide: "dataset:savings_positions",
  defaultFields: WEALTH_POSITIONS_DATASET.defaultFields.filter(
    (field) => field !== "holder",
  ),
  fields: WEALTH_POSITIONS_DATASET.fields.flatMap((field) =>
    field.name === "holder"
      ? []
      : [
          {
            ...field,
            description: DESCRIPTIONS[field.name] ?? field.description,
            sources: SHEET_FIELDS.has(field.name)
              ? ["iol-api"]
              : field.name === "sector"
                ? field.sources
                : SOURCES,
          },
        ],
  ),
};

export const savingsUnavailable = () =>
  new EngineError({
    code: "savings_unavailable",
    message: "Este portal no tiene los ahorros disponibles.",
    fix: "Decí que los ahorros no están disponibles acá; el resto del portal responde igual.",
  });

export function savingsRows(savings: SavingsPortfolio | null): Row[] {
  return savings === null
    ? []
    : wealthPositionRows(savings.portfolio).map((row) =>
        Object.fromEntries(
          Object.entries(row).filter(([field]) => field !== "holder"),
        ),
      );
}

/** Lo que acompaña a las filas: de cuándo es, cuánto cambió y si cierra. */
export function savingsContext(savings: SavingsPortfolio | null, now: string) {
  if (savings === null)
    return { note: "Todavía no llegó ninguna lectura de Balanz." };
  const { portfolio, cash, dayChange, check, on, capturedAt } = savings;
  return {
    totalUsd: portfolio.totalUsd,
    totalArs: portfolio.totalArs,
    mep: portfolio.rate,
    cash,
    dayChange,
    matchesBroker: check.status === "matches",
    readAt: capturedAt,
    ...savingsAge(on, buenosAiresDay(now)),
  };
}
