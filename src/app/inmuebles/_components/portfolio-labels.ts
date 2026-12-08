import type { DealKind } from "@/modules/real-estate/domain/deal-kinds";
import type { RemodelScope } from "@/modules/real-estate/domain/deal-parameters";
import type { ThesisDealKind } from "@/modules/real-estate/domain/real-estate-thesis";
import type {
  DiscardReason,
  Humidity,
  Installations,
  Noise,
  Orientation,
  PortfolioStage,
  Structure,
  VisitScopeReason,
} from "@/modules/real-estate/domain/listing-portfolio";

export const SCOPE_LABELS: Readonly<Record<RemodelScope, string>> = {
  finishes: "Lavado de cara",
  systems: "Cocina y baños",
  full: "Integral",
};

export const STAGE_LABELS: Readonly<Record<PortfolioStage, string>> = {
  following: "Sigo",
  visited: "Visité",
  negotiating: "Negocio",
  purchased: "Compré",
  discarded: "Descarté",
};

export const HUMIDITY_LABELS: Readonly<Record<Humidity, string>> = {
  none: "Sin humedad",
  minor: "Leve",
  severe: "Grave",
};

export const STRUCTURE_LABELS: Readonly<Record<Structure, string>> = {
  sound: "Sana",
  minor_cracks: "Fisuras menores",
  compromised: "Comprometida",
};

export const INSTALLATION_LABELS: Readonly<Record<Installations, string>> = {
  current: "Al día",
  dated: "Viejas",
};

export const NOISE_LABELS: Readonly<Record<Noise, string>> = {
  low: "Bajo",
  moderate: "Medio",
  high: "Alto",
};

export const ORIENTATION_LABELS: Readonly<Record<Orientation, string>> = {
  N: "Norte",
  NE: "Noreste",
  E: "Este",
  SE: "Sureste",
  S: "Sur",
  SW: "Suroeste",
  W: "Oeste",
  NW: "Noroeste",
};

export const SCOPE_REASON_LABELS: Readonly<Record<VisitScopeReason, string>> = {
  structure_compromised: "estructura comprometida",
  humidity_severe: "humedad grave",
  structure_minor_cracks: "fisuras menores",
  humidity_minor: "humedad leve",
  installations_dated: "instalaciones viejas",
  all_sound: "humedad, estructura e instalaciones sanas",
};

/** El tono de cada rubro: lo que empuja la obra se marca. */
export function severityTone(
  value: Humidity | Structure | Installations | Noise | null,
): "negative" | "warning" | "neutral" {
  if (value === "severe" || value === "compromised" || value === "high")
    return "negative";
  if (
    value === "minor" ||
    value === "minor_cracks" ||
    value === "dated" ||
    value === "moderate"
  )
    return "warning";
  return "neutral";
}

export const DISCARD_LABELS: Readonly<Record<DiscardReason, string>> = {
  price: "Precio",
  location: "Ubicación",
  condition: "Estado",
  layout: "Distribución",
  size: "Tamaño",
  other: "Otro",
};

export const DEAL_KIND_LABELS: Readonly<Record<DealKind, string>> = {
  livein: "Vivir",
  flip: "Flip",
  rent: "Alquilar",
  develop: "Desarrollo",
  expand: "Ampliar",
  parking: "Playa",
};

/** Lo que una tesis puede pedir: un caso o el mejor uso (`F13-20`). */
export const THESIS_DEAL_KIND_LABELS: Readonly<Record<ThesisDealKind, string>> =
  { ...DEAL_KIND_LABELS, best_use: "Mejor uso" };
