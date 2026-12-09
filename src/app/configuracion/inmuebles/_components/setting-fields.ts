import { DEAL_KIND_LABELS } from "@/app/inmuebles/_components/portfolio-labels";
import { BUSINESS_KINDS } from "@/modules/real-estate/domain/deal-kinds";
import {
  DEAL_PARAMETER_KEYS,
  DEAL_PARAMETER_SPECS,
  dealParameters,
  type DealParameterKey,
  type DealSettings,
} from "@/modules/real-estate/domain/deal-settings";

/** Cómo se escribe cada número: una fracción guardada se edita en por ciento. */
export type SettingUnit =
  "percent" | "months" | "icc" | "arsPerM2" | "ars" | "usd" | "usdPerM2" | "m2";

export const UNIT_SUFFIX: Readonly<Record<SettingUnit, string>> = {
  percent: "%",
  months: "meses",
  icc: "× ICC",
  arsPerM2: "$/m²",
  ars: "$/mes",
  usd: "USD",
  usdPerM2: "USD/m²",
  m2: "m²",
};

type SettingField = {
  readonly label: string;
  readonly unit: SettingUnit;
  /** Qué mueve, en una frase. */
  readonly help: string;
};

export const SETTING_FIELDS: Readonly<Record<DealParameterKey, SettingField>> =
  {
    annualReturn: {
      label: "Retorno por año",
      unit: "percent",
      help: "Lo que tiene que crecer por año, en dólares, todo lo que ponés: compra, gastos y obra.",
    },
    rentYield: {
      label: "Renta por año",
      unit: "percent",
      help: "Lo que tiene que dejar el alquiler en un año, ya sin gastos ni meses vacíos, sobre compra, gastos y obra.",
    },
    parkingYield: {
      label: "Renta de una playa",
      unit: "percent",
      help: "Lo mismo que a un alquiler, pero con la obra y el riesgo de poner una playa.",
    },
    almostWithin: {
      label: "A negociar bajando hasta",
      unit: "percent",
      help: "La baja que estás dispuesto a pedir. Una tesis tiene la suya.",
    },
    worksOverrun: {
      label: "Obra más cara",
      unit: "percent",
      help: "El colchón: para decidir, la obra se supone así de más cara que la calculada.",
    },
    closingDiscount: {
      label: "Se vende más barato",
      unit: "percent",
      help: "Cuánto menos que lo publicado se cobra al vender.",
    },
    iccArsPerM2: {
      label: "ICC-Córdoba",
      unit: "arsPerM2",
      help: "El costo de construir un metro según la Provincia. Toda la obra es un múltiplo de éste.",
    },
    worksFinishes: {
      label: "Obra: lavado de cara",
      unit: "icc",
      help: "Pintura, pisos y arreglos, por metro cubierto.",
    },
    worksSystems: {
      label: "Obra: cocina y baños",
      unit: "icc",
      help: "Cocina y baños nuevos con sus instalaciones.",
    },
    worksFull: {
      label: "Obra: integral",
      unit: "icc",
      help: "Instalaciones, techos y redistribución.",
    },
    worksNew: {
      label: "Construir de cero",
      unit: "icc",
      help: "El metro nuevo al desarrollar o ampliar.",
    },
    demolition: {
      label: "Demoler",
      unit: "usdPerM2",
      help: "Por metro cubierto, con el retiro de escombros.",
    },
    liftFinishes: {
      label: "Suma al vender: lavado de cara",
      unit: "percent",
      help: "Cuánto más que las parecidas se vende, hasta su p75.",
    },
    liftSystems: {
      label: "Suma al vender: cocina y baños",
      unit: "percent",
      help: "Cuánto más que las parecidas se vende, hasta su p75.",
    },
    liftFull: {
      label: "Suma al vender: integral",
      unit: "percent",
      help: "Cuánto más que las parecidas se vende, hasta su p75.",
    },
    monthsFinishes: {
      label: "Plazo: lavado de cara",
      unit: "months",
      help: "De comprar a vender.",
    },
    monthsSystems: {
      label: "Plazo: cocina y baños",
      unit: "months",
      help: "De comprar a vender.",
    },
    monthsFull: {
      label: "Plazo: integral",
      unit: "months",
      help: "De comprar a vender.",
    },
    buyCost: {
      label: "Gastos al comprar",
      unit: "percent",
      help: "Sellos, escribano y certificados, sobre el precio.",
    },
    sellCost: {
      label: "Gastos al vender",
      unit: "percent",
      help: "Sellos y certificados, sobre el precio.",
    },
    commission: {
      label: "Comisión, cada vez",
      unit: "percent",
      help: "La inmobiliaria, al comprar y al vender.",
    },
    rentOccupancy: {
      label: "Tiempo alquilada",
      unit: "percent",
      help: "92 % es un mes vacío por año.",
    },
    rentExpenses: {
      label: "Gastos del dueño",
      unit: "percent",
      help: "Administración y arreglos, sobre lo cobrado.",
    },
    developMonths: {
      label: "Plazo de un desarrollo",
      unit: "months",
      help: "De comprar el lote a vender lo construido.",
    },
    sellable: {
      label: "Vendible de lo construido",
      unit: "percent",
      help: "El resto es circulación y espacios comunes.",
    },
    softCosts: {
      label: "Honorarios y permisos",
      unit: "percent",
      help: "Con la comercialización, sobre la obra.",
    },
    newPremium: {
      label: "A estrenar vale más",
      unit: "percent",
      help: "Sobre un departamento medio del barrio.",
    },
    expandMonths: {
      label: "Plazo de ampliar",
      unit: "months",
      help: "De comprar a vender la casa y las unidades.",
    },
    parkingRentArs: {
      label: "Alquiler por plaza",
      unit: "ars",
      help: "Hasta que haya 30 avisos propios de cocheras en alquiler.",
    },
    parkingSpaceM2: {
      label: "Lote por plaza",
      unit: "m2",
      help: "Con circulación y maniobra.",
    },
    parkingOccupancy: {
      label: "Plazas ocupadas",
      unit: "percent",
      help: "En promedio, durante el año.",
    },
    parkingExpenses: {
      label: "Gastos de la playa",
      unit: "percent",
      help: "Sobre lo cobrado.",
    },
    parkingGround: {
      label: "Piso, cerco y luz",
      unit: "usdPerM2",
      help: "Sobre todo el lote.",
    },
    parkingGate: { label: "Portón", unit: "usd", help: "Uno por playa." },
    parkingRoof: {
      label: "Techo",
      unit: "usdPerM2",
      help: "Sólo en el Centro.",
    },
  };

const number = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 4,
});

/** El número como se escribe en su campo, sin la unidad. */
export function settingText(key: DealParameterKey, value: number): string {
  return number.format(
    SETTING_FIELDS[key].unit === "percent"
      ? Number((value * 100).toFixed(4))
      : value,
  );
}

/** El mismo número para leer, con su unidad. */
export function settingLabel(key: DealParameterKey, value: number): string {
  return `${settingText(key, value)} ${UNIT_SUFFIX[SETTING_FIELDS[key].unit]}`;
}

/** «1.066.368,8», «3,5» o «3.5»: el punto separa miles sólo de a tres cifras. */
const THOUSANDS = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/u;
const PLAIN = /^\d+(?:[.,]\d+)?$/u;

/** Lo que el owner escribió, o `null` si no es un número dentro de su rango. */
export function parseSetting(
  key: DealParameterKey,
  text: string,
): number | null {
  const trimmed = text.trim();
  const normal = THOUSANDS.test(trimmed)
    ? trimmed.replaceAll(".", "").replace(",", ".")
    : PLAIN.test(trimmed)
      ? trimmed.replace(",", ".")
      : null;
  if (normal === null) return null;
  const written = Number(normal);
  const value =
    SETTING_FIELDS[key].unit === "percent"
      ? Number((written / 100).toFixed(6))
      : written;
  const { min, max } = DEAL_PARAMETER_SPECS[key];
  return value >= min && value <= max ? value : null;
}

export function settingRange(key: DealParameterKey): string {
  const { min, max } = DEAL_PARAMETER_SPECS[key];
  return `Entre ${settingText(key, min)} y ${settingLabel(key, max)}`;
}

export type SettingChange = {
  readonly label: string;
  readonly from: string;
  readonly to: string;
};

/** Qué cambió entre dos revisiones, para el historial. */
export function settingChanges(
  before: DealSettings,
  after: DealSettings,
): readonly SettingChange[] {
  const from = dealParameters(before);
  const to = dealParameters(after);
  const changes: SettingChange[] = DEAL_PARAMETER_KEYS.filter(
    (key) => from[key] !== to[key],
  ).map((key) => ({
    label: SETTING_FIELDS[key].label,
    from: settingLabel(key, from[key]),
    to: settingLabel(key, to[key]),
  }));
  if (from.iccMonth !== to.iccMonth)
    changes.push({
      label: "Mes del ICC",
      from: from.iccMonth,
      to: to.iccMonth,
    });
  const state = (on: boolean) => (on ? "sí" : "no");
  for (const kind of BUSINESS_KINDS) {
    const [was, is] = [from, to].map((p) => p.businesses.includes(kind));
    if (was !== is)
      changes.push({
        label: DEAL_KIND_LABELS[kind],
        from: state(was),
        to: state(is),
      });
  }
  return changes;
}
