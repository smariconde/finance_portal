import type { AssetClass } from "@/modules/wealth/domain/wealth-instrument";
import type { CutKey } from "@/modules/wealth/domain/wealth-portfolio";
import type { WealthPart } from "@/modules/wealth/domain/wealth-freshness";

export const CLASS_LABEL: Record<AssetClass, string> = {
  cedear_etf: "CEDEAR de ETF",
  cedear: "CEDEAR",
  stock: "Acción local",
  corporate_bond: "ON",
  government_bond: "Bono público",
  bill: "Letra",
  fund: "Fondo común",
  repo: "Caución",
  check: "Cheque",
  option: "Opción",
  unclassified: "Sin clasificar",
};

const EXPOSURE_LABEL: Record<string, string> = {
  usd: "Dólares",
  ars: "Pesos",
  ars_cer: "Pesos, ajusta por CER",
  ars_usd_linked: "Pesos, ajusta por dólar",
};
export const exposureLabel = (key: string | null) =>
  key === null ? "Sin clasificar" : (EXPOSURE_LABEL[key] ?? key);

const SHARED: Record<string, string> = {
  cash: "Sin invertir",
  unclassified: "Sin clasificar",
  diversified: "Diversificado",
};

export function sliceLabel(cut: CutKey, key: string): string {
  if (key in SHARED) return SHARED[key]!;
  if (cut === "class") return CLASS_LABEL[key as AssetClass] ?? key;
  return cut === "currency" ? exposureLabel(key) : key;
}

export const PART_LABEL: Record<WealthPart, string> = {
  account: "saldos y posiciones",
  history: "historia y dólar MEP",
  movements: "movimientos",
  sheets: "fichas de renta fija",
  panel: "precios de renta fija",
  funds: "fondos comunes",
  repos: "tasa de caución",
  issuers: "balances y calificaciones de emisores",
};

/** Qué pasó, en palabras; el código queda al lado para buscarlo. */
export function failureText(code: string | null): string {
  if (code === null) return "No se pudo leer.";
  if (code === "source_disabled") return "IOL está apagado en Torii.";
  if (code.endsWith("budget_exhausted"))
    return "Se agotó la cuota diaria de pedidos a IOL.";
  // `not_read_only` es el código anterior a `F16-13`.
  if (code === "access_mode_refused" || code === "not_read_only")
    return "Torii no lee una cuenta en «Automático». En IOL elegí «Sólo lectura» o «Confirmar operaciones».";
  if (code === "http_401" || code.includes("credential"))
    return "IOL no aceptó el acceso: volvé a conectar la cuenta.";
  if (code === "mass_change_guard")
    return "Más de un décimo de los movimientos dejó de venir: no se cambió nada.";
  if (code.startsWith("http_")) return "IOL respondió con un error.";
  if (/^(?:schema|envelope|not_json|symbol|duplicate|error_)/u.test(code))
    return "IOL respondió con una forma que Torii no reconoce.";
  return "No se pudo leer.";
}
