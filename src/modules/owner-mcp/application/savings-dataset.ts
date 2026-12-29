import { MOVEMENT_CURRENCIES } from "@/modules/savings/domain/savings-history";
import {
  OPERATION_KINDS,
  type SavingsCoverage,
  type SavingsOperation,
  type UnitsCheck,
} from "@/modules/savings/domain/savings-operations";
import {
  savingsAge,
  type SavingsPortfolio,
} from "@/modules/savings/domain/savings-portfolio";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import type { WealthReturnsResult } from "@/modules/wealth/domain/wealth-returns";

import {
  decimalCell,
  type DatasetSpec,
  type Row,
} from "../domain/dataset-catalog";
import { EngineError } from "../domain/engine-inputs";

import {
  fieldsFrom,
  WEALTH_POSITIONS_DATASET,
  WEALTH_RETURNS_DATASET,
  wealthPositionRows,
  wealthReturnRows,
} from "./wealth-datasets";

/**
 * Los ahorros personales del owner para su asistente (`F17-02`, ADR 0094). Es otra
 * cartera que la familiar: dataset propio, sin titular, y nunca se suman.
 */
export type SavingsReader = () => Promise<SavingsPortfolio | null>;
/** La historia (`F17-03`): lo que rindió y cada movimiento. */
export type SavingsHistoryReading = {
  readonly returns: WealthReturnsResult;
  readonly operations: readonly SavingsOperation[];
  readonly coverage: SavingsCoverage | null;
  readonly complete: boolean;
  readonly units: UnitsCheck;
};
export type SavingsHistoryReader = () => Promise<SavingsHistoryReading>;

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

const HIDDEN_RETURN_FIELDS: ReadonlySet<string> = new Set([
  "holder",
  "currency",
  "vsInflation",
]);
export const SAVINGS_RETURNS_DATASET: DatasetSpec = {
  ...WEALTH_RETURNS_DATASET,
  name: "savings_returns",
  rowIs: "cuánto se puso y cuánto rindió la cuenta de Balanz, en dólares",
  description:
    "El rendimiento de /ahorros/historia desde que se abrió la cuenta, sobre el valor diario que publica Balanz. Una sola fila, en dólares. Los aportes salen de esa misma serie: lo que cambió el valor y no la ganancia.",
  guide: "dataset:savings_returns",
  requiredFilters: [],
  defaultOrder: { field: "to", direction: "desc" },
  defaultFields: WEALTH_RETURNS_DATASET.defaultFields.filter(
    (field) => !HIDDEN_RETURN_FIELDS.has(field),
  ),
  fields: WEALTH_RETURNS_DATASET.fields.flatMap((field) =>
    HIDDEN_RETURN_FIELDS.has(field.name)
      ? []
      : [
          {
            ...field,
            unit: field.unit === "currency:currency" ? "USD" : field.unit,
            sources: field.sources.map((source) =>
              source === "iol-mcp" ? SOURCES[0] : source,
            ),
          },
        ],
  ),
};

export const savingsReturnRows = ({ returns }: SavingsHistoryReading): Row[] =>
  wealthReturnRows("USD", [{ holder: null, result: returns }]).map((row) =>
    Object.fromEntries(
      Object.entries(row).filter(([field]) => !HIDDEN_RETURN_FIELDS.has(field)),
    ),
  );

const moved = fieldsFrom(SOURCES);
export const SAVINGS_MOVEMENTS_DATASET: DatasetSpec = {
  name: "savings_movements",
  rowIs: "una operación, un cobro, un aporte u otro movimiento en Balanz",
  description:
    "Los movimientos de /ahorros/historia. Una compra o un cobro es una fila; sus gastos, que Balanz descuenta aparte y en pesos, van en costsArs. context.complete dice si ya se leyó desde que se abrió la cuenta, y context.units si lo comprado menos lo vendido da lo que se tiene.",
  guide: "dataset:savings_movements",
  defaultFields: [
    "on",
    "kind",
    "symbol",
    "quantity",
    "price",
    "amount",
    "currency",
    "costsArs",
  ],
  requiredFilters: [],
  defaultOrder: { field: "on", direction: "desc" },
  fields: [
    moved("on", "date", null, "Cuándo se concertó."),
    moved("settledOn", "date", null, "Cuándo se liquidó."),
    moved(
      "kind",
      "enum",
      null,
      "Qué fue. repo es una caución; conversion, un cambio entre saldos en dólares; unknown no se reconoció y no está en ninguna suma del portal.",
      { groupable: true, kind: "computed", values: OPERATION_KINDS },
    ),
    moved("symbol", "text", null, "La especie; null en un aporte o un cargo.", {
      groupable: true,
    }),
    moved(
      "quantity",
      "decimal",
      "nominales",
      "Lo que entró, o salió con signo menos; null si no movió títulos.",
      { decimals: 4 },
    ),
    moved(
      "price",
      "decimal",
      "currency:currency",
      "El precio de una compra o una venta.",
      { decimals: 4 },
    ),
    moved(
      "currency",
      "enum",
      null,
      "ARS, USD, USD_7000 (dólares cobrados de un título) o USD_CABLE.",
      { groupable: true, values: MOVEMENT_CURRENCIES },
    ),
    moved(
      "amount",
      "decimal",
      "currency:currency",
      "Lo que entró a la cuenta; negativo si salió. No suma monedas distintas.",
      { decimals: 2, summable: true },
    ),
    moved(
      "costsArs",
      "decimal",
      "ARS",
      "Gastos e impuestos aparte, en pesos. 0 si Balanz no informó una fila de gastos.",
      { decimals: 2, summable: true },
    ),
  ],
};

export const savingsMovementRows = ({
  operations,
}: SavingsHistoryReading): Row[] =>
  operations.map((row) => ({
    on: row.on,
    settledOn: row.settledOn,
    kind: row.kind,
    symbol: row.ticker,
    quantity: decimalCell(row.quantity),
    price: decimalCell(row.price),
    currency: row.currency,
    amount: decimalCell(row.amount),
    costsArs: decimalCell(row.costsArs),
  }));

export const savingsMovementContext = ({
  coverage,
  complete,
  units,
}: SavingsHistoryReading) =>
  coverage === null
    ? { note: "Todavía no llegó ningún movimiento de Balanz." }
    : { ...coverage, complete, units };
