import { z } from "zod";

import { BUSINESS_KINDS, type BusinessKind, type DealKind } from "./deal-kinds";
import {
  BUILD_SCHEDULE,
  BUSINESS_TERMS,
  CLOSING_DISCOUNT,
  DECLARED_ICC_CORDOBA,
  DEMOLITION,
  DEVELOPMENT,
  EXPANSION,
  FLIP,
  PARKING,
  RENTAL,
  REMODEL_SCOPE,
  RESALE_VALUE,
  TRANSACTION_COSTS,
  VERDICT_TERMS,
  type ParameterSource,
  type RemodelScope,
} from "./deal-parameters";

/**
 * Los números con que se calculan los negocios, editables por el owner desde
 * Configuración (`deal-settings-1.0.0`, `F13-32`).
 *
 * - **Se guarda sólo lo que el owner cambió.** Lo demás sale de
 *   `deal-parameters`, así un valor del portal que mejora sigue llegando. Cada
 *   guardado es una revisión en `re_deal_settings`; nada se borra.
 * - **Rige al leer**: todo caso se calcula al abrir la página con los
 *   parámetros de ese momento (`dealParameters`), que viajan explícitos hasta
 *   cada cuenta. Ninguna los lee de una constante.
 * - **Los hashes**: el de un caso suma los cambios del owner que lo mueven
 *   (`hashedIn`) y ninguno más. Sin cambios es el de siempre, y cambiar el
 *   alquiler no mueve una negociación congelada por remodelar.
 * - **No se edita** lo que es medición o norma: el modelo de valor, la
 *   ordenanza, los mínimos de avisos parecidos ni el precio a revisar.
 */
export const DEAL_SETTINGS_VERSION = "deal-settings-1.0.0";

type ParameterSpec = {
  /** El valor del portal. */
  readonly default: number;
  readonly min: number;
  readonly max: number;
  /** Los casos cuyo hash suma este parámetro cuando el owner lo cambió. */
  readonly hashedIn: readonly DealKind[];
  readonly source: ParameterSource;
};

const EVERY: readonly DealKind[] = [
  "livein",
  "flip",
  "rent",
  "develop",
  "expand",
  "parking",
];
const SOLD: readonly DealKind[] = ["flip", "develop", "expand"];

const spec = (
  value: number,
  [min, max]: readonly [number, number],
  hashedIn: readonly DealKind[],
  source: ParameterSource,
): ParameterSpec => ({ default: value, min, max, hashedIn, source });

/** Fracciones salvo los meses, los múltiplos del ICC y los montos. */
export const DEAL_PARAMETER_SPECS = {
  // Qué se pide
  annualReturn: spec(
    BUSINESS_TERMS.requiredAnnualReturn,
    [0, 1],
    SOLD,
    BUSINESS_TERMS.source,
  ),
  rentYield: spec(
    RENTAL.requiredNetYield,
    [0.01, 0.3],
    ["rent"],
    RENTAL.source,
  ),
  parkingYield: spec(
    PARKING.requiredYield,
    [0.01, 1],
    ["parking"],
    BUSINESS_TERMS.source,
  ),
  almostWithin: spec(
    VERDICT_TERMS.almostWithin,
    [0.01, 0.5],
    [],
    VERDICT_TERMS.source,
  ),
  worksOverrun: spec(
    VERDICT_TERMS.worksOverrun,
    [0, 1],
    EVERY,
    VERDICT_TERMS.source,
  ),
  newWorksOverrun: spec(
    VERDICT_TERMS.newWorksOverrun,
    [0, 1],
    ["develop", "expand"],
    VERDICT_TERMS.source,
  ),
  closingDiscount: spec(
    CLOSING_DISCOUNT.fraction,
    [0, 0.3],
    ["livein", ...SOLD],
    CLOSING_DISCOUNT.source,
  ),
  // Obra. El ICC ya entra en el hash por el contexto del caso.
  iccArsPerM2: spec(
    Number(DECLARED_ICC_CORDOBA.arsPerM2),
    [100_000, 100_000_000],
    [],
    DECLARED_ICC_CORDOBA.source,
  ),
  worksFinishes: spec(
    REMODEL_SCOPE.multipliers.finishes,
    [0, 3],
    ["livein", "flip", "rent"],
    REMODEL_SCOPE.source,
  ),
  worksSystems: spec(
    REMODEL_SCOPE.multipliers.systems,
    [0, 3],
    ["livein", "flip", "rent"],
    REMODEL_SCOPE.source,
  ),
  worksFull: spec(
    REMODEL_SCOPE.multipliers.full,
    [0, 3],
    ["livein", "flip", "rent"],
    REMODEL_SCOPE.source,
  ),
  worksNew: spec(
    REMODEL_SCOPE.newBuildMultiplier,
    [0.5, 5],
    ["develop", "expand"],
    REMODEL_SCOPE.source,
  ),
  demolition: spec(
    DEMOLITION.usdPerM2,
    [0, 300],
    ["develop", "parking"],
    DEMOLITION.source,
  ),
  // Remodelar y revender
  liftFinishes: spec(
    RESALE_VALUE.lift.finishes,
    [0, 1],
    ["livein", "flip"],
    RESALE_VALUE.source,
  ),
  liftSystems: spec(
    RESALE_VALUE.lift.systems,
    [0, 1],
    ["livein", "flip"],
    RESALE_VALUE.source,
  ),
  liftFull: spec(
    RESALE_VALUE.lift.full,
    [0, 1],
    ["livein", "flip"],
    RESALE_VALUE.source,
  ),
  monthsFinishes: spec(FLIP.months.finishes, [1, 60], ["flip"], FLIP.source),
  monthsSystems: spec(FLIP.months.systems, [1, 60], ["flip"], FLIP.source),
  monthsFull: spec(FLIP.months.full, [1, 60], ["flip"], FLIP.source),
  // Comprar y vender
  buyCost: spec(
    TRANSACTION_COSTS.buyCostPct,
    [0, 0.2],
    EVERY,
    TRANSACTION_COSTS.source,
  ),
  sellCost: spec(
    TRANSACTION_COSTS.sellCostPct,
    [0, 0.2],
    SOLD,
    TRANSACTION_COSTS.source,
  ),
  commission: spec(
    TRANSACTION_COSTS.commissionPct,
    [0, 0.1],
    EVERY,
    TRANSACTION_COSTS.source,
  ),
  // Alquilar
  rentOccupancy: spec(RENTAL.occupancy, [0.1, 1], ["rent"], RENTAL.source),
  rentExpenses: spec(RENTAL.expensesPct, [0, 0.9], ["rent"], RENTAL.source),
  // Desarrollar y ampliar
  developMonths: spec(
    BUSINESS_TERMS.developMonths,
    [6, 120],
    ["develop"],
    BUSINESS_TERMS.source,
  ),
  sellable: spec(
    DEVELOPMENT.sellableEfficiency,
    [0.3, 1],
    ["develop"],
    DEVELOPMENT.source,
  ),
  softCosts: spec(
    DEVELOPMENT.softCostPct,
    [0, 1],
    ["develop", "expand"],
    DEVELOPMENT.source,
  ),
  // Ya entra en el hash por el precio del departamento nuevo.
  newPremium: spec(DEVELOPMENT.newPremium, [0, 1], [], DEVELOPMENT.source),
  expandMonths: spec(EXPANSION.months, [1, 60], ["expand"], EXPANSION.source),
  // Playa. El alquiler por plaza ya entra en el hash del caso.
  parkingRentArs: spec(
    PARKING.rentArsPerMonth.p50,
    [1_000, 10_000_000],
    [],
    PARKING.source,
  ),
  parkingSpaceM2: spec(
    PARKING.m2PerSpace,
    [12.5, 60],
    ["parking"],
    PARKING.source,
  ),
  parkingOccupancy: spec(
    PARKING.occupancy,
    [0.1, 1],
    ["parking"],
    PARKING.source,
  ),
  parkingExpenses: spec(
    PARKING.expensesPct,
    [0, 0.9],
    ["parking"],
    PARKING.source,
  ),
  parkingGround: spec(
    PARKING.groundUsdPerM2,
    [0, 500],
    ["parking"],
    PARKING.source,
  ),
  parkingGate: spec(PARKING.gateUsd, [0, 100_000], ["parking"], PARKING.source),
  parkingRoof: spec(
    PARKING.roofUsdPerM2,
    [0, 1_000],
    ["parking"],
    PARKING.source,
  ),
} as const satisfies Record<string, ParameterSpec>;

export type DealParameterKey = keyof typeof DEAL_PARAMETER_SPECS;

export const DEAL_PARAMETER_KEYS = Object.keys(
  DEAL_PARAMETER_SPECS,
) as readonly DealParameterKey[];

/** Lo que usa una cuenta: cada número, ya con los cambios del owner. */
export type DealParameters = Readonly<Record<DealParameterKey, number>> & {
  /** El mes que mide `iccArsPerM2`, para pasarlo a dólares. */
  readonly iccMonth: string;
  /** El día en que se declaró `parkingRentArs`, para pasarlo a dólares. */
  readonly parkingRentOn: string;
  /** Los negocios que compiten por el mejor uso. */
  readonly businesses: readonly BusinessKind[];
};

/** Lo que el owner cambió sobre los valores del portal. */
export type DealSettings = {
  readonly values: Readonly<Partial<Record<DealParameterKey, number>>>;
  /** El mes de un ICC propio; `null` con el del portal. */
  readonly iccMonth: string | null;
  /** Cuándo el owner puso su alquiler por plaza; `null` con el del portal. */
  readonly parkingRentOn: string | null;
  /** Los negocios que el owner sacó. */
  readonly off: readonly BusinessKind[];
};

export const NO_SETTINGS: DealSettings = {
  values: {},
  iccMonth: null,
  parkingRentOn: null,
  off: [],
};

export function dealParameters(settings: DealSettings): DealParameters {
  const numbers = Object.fromEntries(
    DEAL_PARAMETER_KEYS.map((key) => [
      key,
      settings.values[key] ?? DEAL_PARAMETER_SPECS[key].default,
    ]),
  ) as Record<DealParameterKey, number>;
  return {
    ...numbers,
    iccMonth: settings.iccMonth ?? DECLARED_ICC_CORDOBA.month,
    parkingRentOn: settings.parkingRentOn ?? PARKING.rentDeclaredOn,
    businesses: BUSINESS_KINDS.filter((kind) => !settings.off.includes(kind)),
  };
}

export const DEFAULT_DEAL_PARAMETERS: DealParameters =
  dealParameters(NO_SETTINGS);

/** Los cambios del owner que mueven un caso; `null` si ninguno lo mueve. */
export function settingsInHash(
  kind: DealKind,
  parameters: DealParameters,
  /** Otros que ese caso leyó esta vez, como los de una cochera en alquiler. */
  also: readonly DealParameterKey[] = [],
): Readonly<Record<string, string>> | null {
  const moved = DEAL_PARAMETER_KEYS.filter(
    (key) =>
      ((DEAL_PARAMETER_SPECS[key] as ParameterSpec).hashedIn.includes(kind) ||
        also.includes(key)) &&
      parameters[key] !== DEAL_PARAMETER_SPECS[key].default,
  );
  return moved.length === 0
    ? null
    : Object.fromEntries(moved.map((key) => [key, String(parameters[key])]));
}

// ── Guardar ─────────────────────────────────────────────────────────────────

const valuesSchema = z
  .object(
    Object.fromEntries(
      DEAL_PARAMETER_KEYS.map((key) => {
        const { min, max } = DEAL_PARAMETER_SPECS[key];
        return [key, z.number().min(min).max(max).optional()];
      }),
    ) as Record<DealParameterKey, z.ZodOptional<z.ZodNumber>>,
  )
  .strict();

const MONTH = /^20\d{2}-(?:0[1-9]|1[0-2])$/u;

const draftShape = {
  values: valuesSchema,
  iccMonth: z.string().regex(MONTH).nullable(),
  off: z.array(z.enum(BUSINESS_KINDS)).max(BUSINESS_KINDS.length),
};

/** Lo que el owner está por guardar: cerrado, cada número en su rango. */
export const dealSettingsDraftSchema = z.object(draftShape).strict();
export type DealSettingsDraft = z.output<typeof dealSettingsDraftSchema>;

export const dealSettingsRequestSchema = z
  .object({
    /** La revisión sobre la que se editó; 0 si no había ninguna. */
    baseRevision: z.number().int().min(0),
    ...draftShape,
  })
  .strict();

/**
 * Los cambios que se guardan: sin lo que quedó igual al portal, con el ICC y
 * su mes juntos y con el día de un alquiler por plaza nuevo. Un mes del ICC que
 * no terminó no tiene tipo de cambio de cierre: `null`.
 */
export function settingsFromDraft(
  draft: DealSettingsDraft,
  previous: DealSettings,
  /** Hoy en Buenos Aires. */
  today: string,
): DealSettings | null {
  const values: Partial<Record<DealParameterKey, number>> = {};
  for (const key of DEAL_PARAMETER_KEYS) {
    const value = draft.values[key];
    if (value !== undefined && value !== DEAL_PARAMETER_SPECS[key].default)
      values[key] = value;
  }
  const month = draft.iccMonth ?? DECLARED_ICC_CORDOBA.month;
  if (month >= today.slice(0, 7)) return null;
  const ownIcc =
    values.iccArsPerM2 !== undefined || month !== DECLARED_ICC_CORDOBA.month;
  if (ownIcc) values.iccArsPerM2 ??= DEAL_PARAMETER_SPECS.iccArsPerM2.default;
  return {
    values: ordered(values),
    iccMonth: ownIcc ? month : null,
    parkingRentOn:
      values.parkingRentArs === undefined
        ? null
        : values.parkingRentArs === previous.values.parkingRentArs
          ? (previous.parkingRentOn ?? today)
          : today,
    off: BUSINESS_KINDS.filter((kind) => draft.off.includes(kind)),
  };
}

function ordered(
  values: Partial<Record<DealParameterKey, number>>,
): DealSettings["values"] {
  return Object.fromEntries(
    DEAL_PARAMETER_KEYS.flatMap((key) =>
      values[key] === undefined ? [] : [[key, values[key]]],
    ),
  );
}

export function sameSettings(a: DealSettings, b: DealSettings): boolean {
  const text = (settings: DealSettings) =>
    JSON.stringify([
      ordered(settings.values),
      settings.iccMonth,
      settings.parkingRentOn,
      settings.off,
    ]);
  return text(a) === text(b);
}

/**
 * Lo guardado, leído con las reglas de hoy: un parámetro que ya no existe o
 * quedó fuera de rango se ignora y rige el del portal.
 */
export function readDealSettings(stored: unknown): DealSettings {
  const source = z
    .object({
      values: z.record(z.string(), z.unknown()).catch({}),
      iccMonth: z.string().regex(MONTH).nullable().catch(null),
      parkingRentOn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/u)
        .nullable()
        .catch(null),
      off: z.array(z.unknown()).catch([]),
    })
    .safeParse(stored);
  if (!source.success) return NO_SETTINGS;
  const values: Partial<Record<DealParameterKey, number>> = {};
  for (const key of DEAL_PARAMETER_KEYS) {
    const { min, max } = DEAL_PARAMETER_SPECS[key];
    const value = z
      .number()
      .min(min)
      .max(max)
      .safeParse(source.data.values[key]);
    if (value.success) values[key] = value.data;
  }
  return {
    values,
    iccMonth: source.data.iccMonth,
    parkingRentOn: source.data.parkingRentOn,
    off: BUSINESS_KINDS.filter((kind) => source.data.off.includes(kind)),
  };
}

// ── Cuentas que comparten los casos ─────────────────────────────────────────

/** Gastos y comisión del comprador: el precio × esto es lo que sale. */
export const buyFactor = (p: DealParameters): number =>
  1 + p.buyCost + p.commission;

/** Lo que queda de una venta después de gastos y comisión. */
export const sellFactor = (p: DealParameters): number =>
  1 - p.sellCost - p.commission;

/** Cuánto tiene que crecer lo invertido en `months` al retorno exigido. */
export const requiredGrowth = (months: number, p: DealParameters): number =>
  (1 + p.annualReturn) ** (months / 12);

/** La obra por m² cubierto, como múltiplo del ICC. */
export const worksMultiplier = (
  scope: RemodelScope,
  p: DealParameters,
): number =>
  ({ finishes: p.worksFinishes, systems: p.worksSystems, full: p.worksFull })[
    scope
  ];

/** Los meses de comprar, remodelar y vender, según la obra. */
export const flipMonths = (scope: RemodelScope, p: DealParameters): number =>
  ({
    finishes: p.monthsFinishes,
    systems: p.monthsSystems,
    full: p.monthsFull,
  })[scope];

/**
 * Lo que vale una casa en una altura de su banda con la obra hecha
 * (`resale-value-1.0.0`): nunca más que el p75 de las parecidas.
 */
export function resaleValue(
  band: { readonly p25: number; readonly p50: number; readonly p75: number },
  quantile: "p25" | "p50" | "p75",
  scope: RemodelScope,
  p: DealParameters,
): number {
  return resaleValueAt(band, band[quantile], scope, p);
}

/** Lo mismo desde un valor sin obra ya leído de la banda (`F15-02`). */
export function resaleValueAt(
  band: { readonly p75: number },
  value: number,
  scope: RemodelScope,
  p: DealParameters,
): number {
  const lift = {
    finishes: p.liftFinishes,
    systems: p.liftSystems,
    full: p.liftFull,
  }[scope];
  return Math.min(band.p75, value * (1 + lift));
}

/** El escenario estricto: valor o alquiler al p50 y la obra con su colchón. */
export const STRICT_VALUE = "p50";
/** Los negocios que construyen de cero: su colchón es el de obra nueva. */
export const BUILDS_NEW: ReadonlySet<DealKind> = new Set(["develop", "expand"]);

/**
 * El colchón de obra del escenario estricto de un caso (`F15-13`): obra nueva
 * en desarrollar y ampliar, reforma en lo demás.
 */
export const strictWorksFactorOf = (
  kind: DealKind,
  p: DealParameters,
): number => 1 + (BUILDS_NEW.has(kind) ? p.newWorksOverrun : p.worksOverrun);

/**
 * Lo que vale hoy cada dólar de obra de un negocio que construye
 * (`build-schedule-cordoba-1.0.0`): pagado parejo entre `worksStart` y
 * `worksEnd` de sus `months`, descontado al retorno exigido. Es el promedio
 * exacto de `1 / requiredGrowth(t)` en ese tramo; con retorno cero, 1.
 */
export function scheduledWorksDiscount(
  months: number,
  p: DealParameters,
): number {
  const from = months * BUILD_SCHEDULE.worksStart;
  const to = months * BUILD_SCHEDULE.worksEnd;
  const perMonth = Math.log(1 + p.annualReturn) / 12;
  if (!(perMonth > 0) || !(to > from)) return 1 / requiredGrowth(from, p);
  return (
    (Math.exp(-perMonth * from) - Math.exp(-perMonth * to)) /
    (perMonth * (to - from))
  );
}
