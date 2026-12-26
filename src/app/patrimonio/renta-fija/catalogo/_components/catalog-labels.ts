import { formatAmount } from "@/modules/valuation/domain/display-format";
import type {
  CatalogCurve,
  CatalogGap,
  CatalogRow,
  FixedIncomeFamily,
} from "@/modules/wealth/domain/fixed-income-catalog";

const PLAIN = {
  measure: "TIR",
  meaning:
    "lo que rinde por año si se compra a este precio, se cobra todo y se espera al vencimiento.",
};

export const FAMILY: Record<
  FixedIncomeFamily,
  {
    readonly label: string;
    readonly currency: string;
    /** Qué mide el rendimiento de esta familia. */
    readonly measure: string;
    readonly meaning: string;
  }
> = {
  notes_usd: { label: "ON en dólares", currency: "US$", ...PLAIN },
  bonds_usd: { label: "Bonos en dólares", currency: "US$", ...PLAIN },
  fixed_ars: { label: "Tasa fija en pesos", currency: "$", ...PLAIN },
  cer: {
    label: "CER",
    currency: "$",
    measure: "TIR real",
    meaning: "lo que rinde por año por encima de la inflación que mide el CER.",
  },
  usd_linked: {
    label: "Dólar linked",
    currency: "$",
    measure: "TIR en dólares",
    meaning:
      "lo que rinde por año medido al dólar mayorista, que es el que usa para pagar en pesos.",
  },
  tamar: {
    label: "TAMAR",
    currency: "$",
    measure: "Margen",
    meaning:
      "cuánto paga por año por encima de la TAMAR, la tasa de los plazos fijos grandes. Es una tasa variable: no se sabe hoy cuánto va a rendir en pesos.",
  },
};

export const GAP_LABEL: Record<CatalogGap, string> = {
  no_schedule: "IOL no publica sus pagos",
  indexed: "sus pagos dependen de un índice",
  schedule_incomplete: "a la ficha le faltan datos",
  frequency_unknown: "la ficha no dice cada cuánto paga",
  repeated_payment_date: "la ficha repite una fecha de pago",
  payments_missing: "a la ficha le faltan pagos en el medio",
  schedule_ended: "los pagos de la ficha ya terminaron",
  schedule_misses_maturity: "los pagos no llegan al vencimiento",
  amortization_not_100: "los pagos de la ficha no suman el 100 % del capital",
  coupon_contradicts: "la ficha trae dos cupones distintos",
  index_missing: "falta el índice con el que ajusta",
  no_price: "sin precio en la rueda",
  price_not_positive: "sin precio en la rueda",
  yield_out_of_bounds: "el precio no da un rendimiento razonable",
};

export const REVIEW_LABEL: Record<NonNullable<CatalogRow["review"]>, string> = {
  far_above_peers:
    "Rinde muy por encima de las demás: el mercado ve un riesgo o la ficha está mal.",
  far_below_peers:
    "Rinde muy por debajo de las demás: suele ser una ficha mal cargada o un precio viejo.",
  negative_yield:
    "Da un rendimiento negativo: suele ser una ficha mal cargada o un precio viejo.",
};

export const ILLIQUID_LABEL: Record<
  NonNullable<CatalogRow["illiquid"]>,
  string
> = {
  no_recent_trades: "Sin operaciones en la última semana",
  wide_spread: "Puntas muy separadas",
  one_sided: "Falta una punta",
};

export const ratingLabel = (rating: string | null) =>
  rating === null ? "No informada" : rating === "NR" ? "Sin calificar" : rating;

const LAW: Readonly<Record<string, string>> = {
  local: "Argentina",
  foreign: "Extranjera",
};
/** «0,84 puntos sobre la curva»; el signo se lee en palabras. */
export function curveGapLabel(row: CatalogRow): string | null {
  if (row.curveGap === null) return null;
  const size = Math.abs(row.curveGap).toFixed(2);
  if (Number(size) === 0) return "en la curva";
  return `${formatAmount(size, { scale: 2 })} puntos ${row.curveGap > 0 ? "por encima" : "por debajo"} de la curva`;
}

export const curveLabel = (law: CatalogCurve["law"]) =>
  law === null
    ? "Curva"
    : law === "local"
      ? "Curva del Tesoro, ley argentina"
      : "Curva del Tesoro, ley extranjera";

export const lawLabel = (law: string | null) =>
  law === null ? "No informada" : (LAW[law.toLowerCase()] ?? law);
