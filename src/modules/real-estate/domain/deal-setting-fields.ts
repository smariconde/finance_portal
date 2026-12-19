import type { DealParameterKey } from "./deal-settings";

/**
 * Cómo se nombra y se lee cada número de los negocios (`F13-32`): lo usan
 * Configuración y las guías del MCP del owner (`F14-02`), así los dos dicen
 * lo mismo.
 */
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
      help: "El colchón de una reforma: para decidir, se supone así de más cara que la calculada.",
    },
    newWorksOverrun: {
      label: "Obra nueva más cara",
      unit: "percent",
      help: "El colchón al desarrollar o ampliar: un edificio se presupuesta con menos sorpresas que una reforma.",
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
