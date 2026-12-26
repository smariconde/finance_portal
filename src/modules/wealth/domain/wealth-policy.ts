import { z } from "zod";

import {
  createDecimalOperations,
  sum,
  ZERO,
} from "@/modules/numeric/domain/decimal-policy";

import type { AssetClass } from "./wealth-instrument";

/**
 * La política de los titulares (`wealth-policy-1.0.0`, `F16-05`, ADR 0093 §6):
 * cuánto va a cada clase y qué límites no pasar. Los números son de ellos: Torii no
 * trae ninguno puesto ni sugiere uno.
 */
export const WEALTH_POLICY_VERSION = "wealth-policy-1.0.0";

export const PLAN_CLASSES = [
  "global_equity",
  "local_equity",
  "corporate_bond",
  "government_bond",
  "bill",
  "liquidity",
] as const;
export type PlanClass = (typeof PLAN_CLASSES)[number];

const CLASS_OF: Partial<Record<AssetClass, PlanClass>> = {
  cedear_etf: "global_equity",
  cedear: "global_equity",
  stock: "local_equity",
  corporate_bond: "corporate_bond",
  government_bond: "government_bond",
  bill: "bill",
  fund: "liquidity",
  repo: "liquidity",
};
/** `null`: no tiene lugar en el plan (un cheque, una opción, lo sin clasificar). */
export const planClassOf = (assetClass: AssetClass): PlanClass | null =>
  CLASS_OF[assetClass] ?? null;

/**
 * Riesgo argentino (`argentina-risk-1.0.0`): todo menos los CEDEAR y el saldo. Un
 * fondo cuenta entero, porque no se lee qué tiene adentro.
 */
export const isArgentine = (assetClass: AssetClass) =>
  assetClass !== "cedear" && assetClass !== "cedear_etf";
/** Dónde cae un aporte a esa clase. Liquidez es saldo hasta que se coloque. */
export const isArgentineClass = (key: PlanClass) =>
  key !== "global_equity" && key !== "liquidity";

const { parseDecimal, formatDecimal } = createDecimalOperations(
  (code, message) => new Error(`${code}: ${message}`),
);
const PATH = "wealth-policy";

/** Coma o punto para los decimales; los miles no se separan. */
const typedNumber = (pattern: RegExp, error: string) =>
  z
    .string()
    .trim()
    .max(16)
    .regex(pattern, error)
    .transform((value) =>
      formatDecimal(parseDecimal(canonical(value), PATH), PATH),
    );
function canonical(value: string): string {
  const [whole = "0", decimals = ""] = value.replace(",", ".").split(".");
  const kept = decimals.replace(/0+$/u, "");
  const head = whole.replace(/^0+(?=\d)/u, "");
  return kept === "" ? head : `${head}.${kept}`;
}
const percentSchema = typedNumber(
  /^\d{1,3}(?:[.,]\d{1,2})?$/u,
  "not_a_percent",
).refine((value) => Number(value) <= 100, "not_a_percent");
/** Un monto como se escribe: `1500` o `1500,50`. */
export const typedAmountSchema = typedNumber(
  /^\d{1,12}(?:[.,]\d{1,2})?$/u,
  "not_an_amount",
).refine((value) => Number(value) > 0, "not_an_amount");

const emptyToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToNull, schema.nullable());

const capSchema = percentSchema.refine(
  (value) => Number(value) > 0,
  "not_a_percent",
);
export const instrumentSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9.]{1,16}$/u, "not_a_symbol");

export const LADDER_MAX_YEARS = 30;
const ladderSchema = z
  .array(z.number().int().min(1).max(LADDER_MAX_YEARS))
  .max(8)
  .refine(
    (years) => years.every((year, i) => i === 0 || year > years[i - 1]!),
    "not_a_ladder",
  );

const classSchema = z
  .object({
    key: z.enum(PLAN_CLASSES),
    targetPercent: percentSchema,
    /** Puntos que se puede alejar antes de quedar fuera de banda. */
    bandPoints: optional(percentSchema),
    /** Lo que cubre la clase, si lo declararon. Una ON nunca se declara. */
    instrument: optional(instrumentSchema),
  })
  .strict();
export type PolicyClass = z.infer<typeof classSchema>;

export const wealthPolicySchema = z
  .object({
    classes: z.array(classSchema).min(1).max(PLAN_CLASSES.length),
    /** Lo primero que se completa, en dólares. */
    reserveUsd: optional(typedAmountSchema),
    /** Por debajo de esto no se compra. */
    minimumUsd: optional(typedAmountSchema),
    /** De ON, en porcentaje de toda la cartera. */
    issuerCapPercent: optional(capSchema),
    sectorCapPercent: optional(capSchema),
    argentinaCapPercent: optional(capSchema),
    /** Hasta cuántos años llega cada escalón de ON; vacío, sin escalera. */
    ladderYears: ladderSchema,
  })
  .strict()
  .superRefine((policy, context) => {
    const issue = (message: string, path: (string | number)[]) =>
      context.addIssue({ code: "custom", message, path });
    const keys = policy.classes.map(({ key }) => key);
    if (new Set(keys).size !== keys.length) issue("repeated", ["classes"]);
    const total = sum(
      policy.classes.map((row) => parseDecimal(row.targetPercent, PATH)),
    );
    if (!total.equals(parseDecimal("100", PATH))) {
      issue("not_one_hundred", ["classes"]);
    }
    policy.classes.forEach((row, index) => {
      if (row.key === "corporate_bond" && row.instrument !== null) {
        issue("note_not_declared", ["classes", index, "instrument"]);
      }
    });
  });
export type WealthPolicy = z.infer<typeof wealthPolicySchema>;

/** Lo que manda la página: una clase sin porcentaje no está en el plan. */
export const policyFormSchema = z
  .object({
    classes: z
      .array(
        z
          .object({
            key: z.enum(PLAN_CLASSES),
            targetPercent: z.string().max(16),
            bandPoints: z.string().max(16),
            instrument: z.string().max(32),
          })
          .strict(),
      )
      .max(PLAN_CLASSES.length),
    reserveUsd: z.string().max(16),
    minimumUsd: z.string().max(16),
    issuerCapPercent: z.string().max(16),
    sectorCapPercent: z.string().max(16),
    argentinaCapPercent: z.string().max(16),
    /** `2, 4, 6`. */
    ladderYears: z.string().max(64),
  })
  .strict();
export type PolicyForm = z.infer<typeof policyFormSchema>;

export type PolicyFormResult =
  | { readonly ok: true; readonly policy: WealthPolicy }
  /** `field` es el nombre del campo; `classes.<clase>.<campo>` en la tabla. */
  | { readonly ok: false; readonly field: string; readonly code: string };

export function policyFromForm(form: PolicyForm): PolicyFormResult {
  const rows = form.classes.filter(
    ({ targetPercent }) => !/^\s*(?:0+(?:[.,]0+)?)?\s*$/u.test(targetPercent),
  );
  if (rows.length === 0) return { ok: false, field: "classes", code: "empty" };
  const steps = form.ladderYears
    .split(/[\s,;]+/u)
    .filter((step) => step !== "");
  if (steps.some((step) => !/^\d{1,2}$/u.test(step))) {
    return { ok: false, field: "ladderYears", code: "not_a_ladder" };
  }
  const parsed = wealthPolicySchema.safeParse({
    ...form,
    classes: rows,
    ladderYears: steps.map(Number),
  });
  if (parsed.success) return { ok: true, policy: parsed.data };
  const issue = parsed.error.issues[0]!;
  const [first, index, name] = issue.path;
  const row = typeof index === "number" ? rows[index] : undefined;
  return {
    ok: false,
    field:
      first === "classes" && row !== undefined
        ? `classes.${row.key}.${String(name)}`
        : String(first),
    code: first === "ladderYears" ? "not_a_ladder" : issue.message,
  };
}

export const samePolicy = (a: WealthPolicy, b: WealthPolicy) =>
  JSON.stringify(wealthPolicySchema.parse(a)) ===
  JSON.stringify(wealthPolicySchema.parse(b));

export const policyReasonSchema = z
  .string()
  .trim()
  .min(3, "reason_required")
  .max(200, "reason_too_long")
  .regex(/^[^\p{Cc}\p{Cf}]+$/u, "reason_required");

export const targetOf = (policy: WealthPolicy, key: PlanClass) => {
  const row = policy.classes.find((entry) => entry.key === key);
  return row === undefined ? ZERO : parseDecimal(row.targetPercent, PATH);
};
