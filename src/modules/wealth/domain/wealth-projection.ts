import { z } from "zod";

import type { AssetClass } from "./wealth-instrument";
import {
  planClassOf,
  type PlanClass,
  type WealthPolicy,
} from "./wealth-policy";
import type { WealthPortfolio } from "./wealth-portfolio";

/**
 * A dónde llegamos (`wealth-projection-1.0.0`, `F16-12`, ADR 0093): la cartera de hoy
 * más un aporte por mes, en dólares de hoy, con tres juegos de supuestos que declaran
 * los titulares. No es un pronóstico, y nunca sale una línea sola.
 *
 * - Lo que rinde cada clase se escribe en dólares corrientes; la inflación de Estados
 *   Unidos se descuenta acá. El aporte se mantiene en poder de compra.
 * - Un cobro es el dividendo de las acciones y todo lo que rinden la renta fija y la
 *   liquidez. Lo demás es suba de precio.
 * - Reinvertir un cobro paga la compra, igual que un aporte. El costo por año sale del
 *   rendimiento.
 * - La cartera mantiene siempre el mismo reparto. El aporte entra a fin de mes.
 *
 * Trabaja en `number`: es una estimación. La página la recalcula en el navegador.
 */
export const WEALTH_PROJECTION_VERSION = "wealth-projection-1.0.0";

export const PROJECTION_CASES = ["low", "mid", "high"] as const;
export type ProjectionCase = (typeof PROJECTION_CASES)[number];
export const PROJECTION_ASSETS = ["equity", "bonds", "liquidity"] as const;
export type ProjectionAsset = (typeof PROJECTION_ASSETS)[number];
export const GOAL_KINDS = ["monthly_income", "capital"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export const MAX_GOALS = 6;
export const MAX_PROJECTION_YEARS = 40;

/** Coma o punto para los decimales; los miles no se separan. */
const typed = (pattern: RegExp, code: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(pattern, code)
    .transform((text) => {
      const [whole = "0", decimals = ""] = text
        .replace("−", "-")
        .replace(",", ".")
        .split(".");
      const kept = decimals.replace(/0+$/u, "");
      const head = whole.replace(/^(-?)0+(?=\d)/u, "$1");
      const value = kept === "" ? head : `${head}.${kept}`;
      return value === "-0" ? "0" : value;
    })
    .refine((value) => Number(value) >= min && Number(value) <= max, code);
const percent = (min: number, max: number) =>
  typed(/^[-−]?\d{1,2}(?:[.,]\d{1,2})?$/u, "not_a_percent", min, max);
const amount = (min: number) =>
  typed(/^\d{1,9}(?:[.,]\d{1,2})?$/u, "not_an_amount", min, 999_999_999);
const years = z
  .string()
  .trim()
  .regex(/^\d{1,2}$/u, "not_years")
  .transform((text) => String(Number(text)))
  .refine(
    (value) => Number(value) >= 1 && Number(value) <= MAX_PROJECTION_YEARS,
    "not_years",
  );

const caseSchema = z
  .object({
    equity: percent(-20, 30),
    bonds: percent(-20, 30),
    liquidity: percent(-20, 30),
  })
  .strict();
const goalSchema = z
  .object({ kind: z.enum(GOAL_KINDS), amountUsd: amount(1), years })
  .strict();

/** Los números como texto, igual en la página y guardados. */
export const wealthProjectionSchema = z
  .object({
    monthlyUsd: amount(0),
    years,
    cases: z
      .object({ low: caseSchema, mid: caseSchema, high: caseSchema })
      .strict(),
    dividendPercent: percent(0, 15),
    inflationPercent: percent(0, 20),
    purchaseCostPercent: percent(0, 10),
    yearlyCostPercent: percent(0, 10),
    goals: z.array(goalSchema).max(MAX_GOALS),
  })
  .strict()
  .superRefine((plan, context) => {
    let spread = false;
    for (const asset of PROJECTION_ASSETS) {
      const [low, mid, high] = PROJECTION_CASES.map((key) =>
        Number(plan.cases[key][asset]),
      ) as [number, number, number];
      if (low > mid || mid > high) {
        context.addIssue({
          code: "custom",
          message: "not_ordered",
          path: ["cases", low > mid ? "mid" : "high", asset],
        });
      }
      if (low < high) spread = true;
    }
    if (!spread) {
      context.addIssue({
        code: "custom",
        message: "not_a_range",
        path: ["cases", "high", "equity"],
      });
    }
  });
export type WealthProjection = z.infer<typeof wealthProjectionSchema>;

export type ProjectionProblem = {
  /** La ruta con puntos: `cases.low.equity`, `goals.0.years`. */
  readonly field: string;
  readonly code: string;
};
export type ProjectionParse =
  | { readonly ok: true; readonly plan: WealthProjection }
  | { readonly ok: false; readonly problems: readonly ProjectionProblem[] };

export function parseProjection(input: unknown): ProjectionParse {
  const parsed = wealthProjectionSchema.safeParse(input);
  return parsed.success
    ? { ok: true, plan: parsed.data }
    : {
        ok: false,
        problems: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          code: issue.message,
        })),
      };
}

export const sameProjection = (a: WealthProjection, b: WealthProjection) =>
  JSON.stringify(wealthProjectionSchema.parse(a)) ===
  JSON.stringify(wealthProjectionSchema.parse(b));

/** Qué parte de la cartera va a cada clase; suma 1. */
export type ProjectionMix = Readonly<Record<ProjectionAsset, number>> & {
  readonly basis: "plan" | "holdings";
};
const ASSET_OF: Record<PlanClass, ProjectionAsset> = {
  global_equity: "equity",
  local_equity: "equity",
  corporate_bond: "bonds",
  government_bond: "bonds",
  bill: "bonds",
  liquidity: "liquidity",
};

/**
 * El reparto del plan o, sin plan, el de hoy: ahí lo que no tiene clase (un cheque,
 * una opción) no pesa. `null` si no queda nada con qué repartir.
 */
export function projectionMix(
  portfolio: WealthPortfolio,
  policy: WealthPolicy | null,
): ProjectionMix | null {
  const parts = { equity: 0, bonds: 0, liquidity: 0 };
  if (policy !== null) {
    for (const { key, targetPercent } of policy.classes) {
      parts[ASSET_OF[key]] += Number(targetPercent);
    }
  } else {
    for (const { key, valueArs } of portfolio.cuts.class) {
      const group =
        key === "cash" ? "liquidity" : planClassOf(key as AssetClass);
      if (group !== null) {
        parts[ASSET_OF[group]] += Math.max(0, Number(valueArs));
      }
    }
  }
  const total = parts.equity + parts.bonds + parts.liquidity;
  if (total <= 0) return null;
  return {
    equity: parts.equity / total,
    bonds: parts.bonds / total,
    liquidity: parts.liquidity / total,
    basis: policy === null ? "holdings" : "plan",
  };
}

/** Lo que le pasa a un dólar en un mes, ya sin inflación. */
type Monthly = {
  /** Sin tocar lo que se cobra. */
  readonly kept: number;
  /** Lo que se cobra. */
  readonly income: number;
  /** Con lo cobrado vuelto a invertir, pagada la compra. */
  readonly reinvested: number;
};

const fraction = (text: string) => Number(text) / 100;

function monthlyOf(
  plan: WealthProjection,
  mix: ProjectionMix,
  key: ProjectionCase,
  costs: boolean,
): Monthly {
  const returns = plan.cases[key];
  const equity = fraction(returns.equity);
  // Si las acciones caen, el dividendo se cobra igual: baja más el precio.
  const dividend = fraction(plan.dividendPercent);
  const income =
    mix.equity * dividend +
    mix.bonds * Math.max(0, fraction(returns.bonds)) +
    mix.liquidity * Math.max(0, fraction(returns.liquidity));
  const growth =
    mix.equity * (equity - dividend) +
    mix.bonds * Math.min(0, fraction(returns.bonds)) +
    mix.liquidity * Math.min(0, fraction(returns.liquidity)) -
    (costs ? fraction(plan.yearlyCostPercent) : 0);
  const inflation = 1 + fraction(plan.inflationPercent);
  const month = (yearly: number) => (yearly / inflation) ** (1 / 12);
  const kept = month(1 + growth);
  const paid = month(1 + growth + income) - kept;
  const cost = costs ? fraction(plan.purchaseCostPercent) : 0;
  return { kept, income: paid, reinvested: kept + paid * (1 - cost) };
}

/** Un valor inicial y un aporte a fin de cada mes. */
function grow(
  start: number,
  monthly: number,
  factor: number,
  months: number,
): number {
  let value = start;
  for (let month = 0; month < months; month += 1) {
    value = value * factor + monthly;
  }
  return value;
}
/** En cuánto se convierte un dólar por mes. */
const annuity = (factor: number, months: number) => grow(0, 1, factor, months);

export type GoalReading = {
  /** Lo que habría ese año: capital, o renta por mes sin achicarlo. */
  readonly reaches: number;
  /** El aporte por mes que llega justo; `null` si ninguno alcanza. */
  readonly requiredMonthly: number | null;
  /** Lo que falta sumar al aporte declarado; cero si alcanza. */
  readonly missingMonthly: number | null;
};
export type CaseResult = {
  readonly value: number;
  /** Lo que puso el rendimiento, ya sin costos ni inflación. Puede ser negativo. */
  readonly earned: number;
  /** Cuánto más habría sin costos. */
  readonly costs: number;
  /** Renta por mes que deja el capital igual en dólares de hoy; nunca negativa. */
  readonly monthlyIncome: number;
  readonly spending: {
    readonly value: number;
    /** Todo lo cobrado y gastado en el camino. */
    readonly spent: number;
    readonly lastMonth: number;
  };
};
export type ProjectionYear = {
  readonly year: number;
  /** Lo que hay hoy más los aportes. */
  readonly contributed: number;
} & Readonly<Record<ProjectionCase, number>>;
export type ProjectionResult = {
  readonly startUsd: number;
  readonly contributions: number;
  readonly years: readonly ProjectionYear[];
  readonly cases: Readonly<Record<ProjectionCase, CaseResult>>;
  readonly goals: readonly Readonly<Record<ProjectionCase, GoalReading>>[];
};

const byCase = <T>(read: (key: ProjectionCase) => T) =>
  ({ low: read("low"), mid: read("mid"), high: read("high") }) as Readonly<
    Record<ProjectionCase, T>
  >;

export function projectWealth(input: {
  readonly startUsd: number;
  readonly mix: ProjectionMix;
  readonly plan: WealthProjection;
}): ProjectionResult {
  const { startUsd, mix, plan } = input;
  const monthly = Number(plan.monthlyUsd);
  const invested = 1 - fraction(plan.purchaseCostPercent);
  const horizon = Number(plan.years);
  const rates = byCase((key) => monthlyOf(plan, mix, key, true));
  const valueAt = (key: ProjectionCase, year: number) =>
    grow(startUsd, monthly * invested, rates[key].reinvested, year * 12);
  const contributions = monthly * 12 * horizon;

  const caseOf = (key: ProjectionCase): CaseResult => {
    const { kept, income, reinvested } = rates[key];
    const value = valueAt(key, horizon);
    const free = monthlyOf(plan, mix, key, false).reinvested;
    let left = startUsd;
    let spent = 0;
    let lastMonth = 0;
    for (let month = 0; month < horizon * 12; month += 1) {
      lastMonth = left * income;
      spent += lastMonth;
      left = left * kept + monthly * invested;
    }
    return {
      value,
      earned: value - startUsd - contributions,
      costs: grow(startUsd, monthly, free, horizon * 12) - value,
      monthlyIncome: value * Math.max(0, reinvested - 1),
      spending: { value: left, spent, lastMonth },
    };
  };

  return {
    startUsd,
    contributions,
    years: Array.from({ length: horizon + 1 }, (_, year) => ({
      year,
      contributed: startUsd + monthly * 12 * year,
      ...byCase((key) => valueAt(key, year)),
    })),
    cases: byCase(caseOf),
    goals: plan.goals.map((goal) =>
      byCase((key): GoalReading => {
        const months = Number(goal.years) * 12;
        const factor = rates[key].reinvested;
        const gain = Math.max(0, factor - 1);
        const value = valueAt(key, Number(goal.years));
        const income = goal.kind === "monthly_income";
        const reaches = income ? value * gain : value;
        if (income && gain === 0) {
          return { reaches, requiredMonthly: null, missingMonthly: null };
        }
        const target = income
          ? Number(goal.amountUsd) / gain
          : Number(goal.amountUsd);
        const required = Math.max(
          0,
          (target - grow(startUsd, 0, factor, months)) /
            (annuity(factor, months) * invested),
        );
        return {
          reaches,
          requiredMonthly: required,
          missingMonthly: Math.max(0, required - monthly),
        };
      }),
    ),
  };
}
