import type {
  PlanBlock,
  PlanLimit,
  RouteBlock,
  RouteLimit,
} from "@/modules/wealth/domain/contribution-router";
import type { PlanClass } from "@/modules/wealth/domain/wealth-policy";

export const PLAN_CLASS_LABEL: Record<PlanClass, string> = {
  global_equity: "CEDEAR",
  local_equity: "Acciones locales",
  corporate_bond: "ON",
  government_bond: "Bonos públicos",
  bill: "Letras",
  liquidity: "Liquidez",
};

export const LIMIT_LABEL: Record<PlanLimit["kind"], string> = {
  reserve: "Reserva",
  argentina: "Riesgo argentino",
  issuer: "Emisor de ON",
  sector: "Sector de ON",
};

export const BLOCK_TEXT: Record<PlanBlock | RouteBlock | "no_policy", string> =
  {
    partial: "Falta leer una cuenta.",
    no_rate: "Falta el dólar MEP.",
    no_reading: "Todavía no se leyó ninguna cuenta.",
    no_account: "Ninguna cuenta opera en esa moneda.",
    not_enough_cash: "Ninguna cuenta tiene ese saldo en esa moneda.",
    no_policy: "Primero cargá el plan.",
  };

export const ROUTE_LIMIT_TEXT: Record<RouteLimit, string> = {
  argentina: "Se llegó al tope de riesgo argentino.",
  issuer_or_sector: "Las ON que pasan no admiten más por emisor o sector.",
  no_candidates: "Ninguna ON del catálogo pasa los límites.",
  minimum: "Una parte no llega al mínimo por compra.",
};

export const rungLabel = (from: number | null, until: number | null) =>
  from === null || until === null ? "Todas" : `${from} a ${until} años`;

export const FIELD_ERROR: Readonly<Record<string, string>> = {
  empty: "Cargá al menos una clase.",
  not_one_hundred: "Los objetivos tienen que sumar 100 %.",
  not_a_percent: "Un porcentaje hasta 100, con dos decimales como mucho.",
  not_an_amount: "Un monto sin puntos de miles.",
  not_a_symbol: "Un código, como figura en IOL.",
  not_a_ladder: "Años enteros de menor a mayor, hasta 8 escalones.",
  reason_required: "Escribí por qué.",
  reason_too_long: "Hasta 200 caracteres.",
};
