import { z } from "zod";
import { computeContentHash } from "@/modules/ingestion/domain/content-hash";
import { utcTimestampSchema } from "@/modules/temporal/domain/temporal-version";
import {
  divide,
  engineDecimalSchema,
  formatDecimal,
  parseDecimal,
  ZERO,
  type Dec,
} from "./decimal-policy";
import {
  profileEvidenceSchema,
  selectValuationMethod,
} from "./method-selection";
import { monetaryFactSchema } from "./valuation-facts";
import { ValuationPolicyError } from "./valuation-error";
import type { ValuationInput } from "./valuation-input";
import { consensusDecisionHolds } from "./consensus-revenue-path";
import {
  CONSENSUS_GROWTH_TRAJECTORY_VERSION,
  deriveGrowthTrajectory,
  derivedGrowthTrajectorySchema,
  nearTermGrowthOf,
} from "./derived-growth-trajectory";
import { growthMarginReferenceSchema } from "./derived-growth-margin";

export const GROWTH_FCFF_ENGINE_VERSION = "growth-fcff-1.0.0";
export const GROWTH_METHODOLOGY_VERSION = "growth-fcff-1.0.0";
/**
 * `1.1.0` (2026-11-19, decisión delegada por el owner con RDDT, CRWD y DDOG
 * medidos): una empresa de pérdidas puede arrancar desde un EBIT base ajustado
 * positivo. El selector la clasifica por el EBIT **reportado** —pérdidas dos de
 * tres años— y el camino arranca del EBIT con I+D y arrendamientos
 * capitalizados, que es positivo cuando la pérdida contable viene de expensar
 * I+D. Los dos métodos de crecimiento corren el mismo motor —ventas, margen que
 * converge, pool de quebrantos, ajuste de fracaso—, así que exigir un EBIT base
 * negativo sólo rechazaba corridas sin cambiar ningún número. `1.0.0` lo sigue
 * exigiendo, para que un snapshot guardado reproduzca su estado.
 */
/**
 * `1.2.0` (`F6-42`, 2026-11-19, decisión delegada por el owner con META,
 * MSFT, RDDT, LLY, NVDA, MELI y MU medidos): el margen objetivo es el de la
 * industria **o el propio, el mayor**. Converger siempre al margen de la
 * industria castigaba a quien ya lo supera: META, con 51 % de margen ajustado,
 * iba al 4,7 % agregado de «Software (Internet)» y valía −45 por acción contra
 * un cierre de 616; MSFT, 299 contra 508. Para una empresa con margen probado,
 * Damodaran fija el objetivo en su propio margen; el de la industria es el
 * destino de quien todavía no llegó. El propio es el EBIT base ajustado sobre
 * las ventas base del snapshot, así que el motor lo recalcula. Un pico de ciclo
 * se sostiene igual (MU): ese caso es del selector, que la manda a crecimiento.
 */
export const REVENUE_MARGIN_VERSION = "revenue-margin-1.2.0";
export const REVENUE_MARGIN_VERSIONS = [
  "revenue-margin-1.0.0",
  "revenue-margin-1.1.0",
  REVENUE_MARGIN_VERSION,
] as const;

export type GrowthTargetMargin = {
  readonly value: string;
  readonly basis: "industry" | "company_above_industry";
};

/**
 * `1.2.0`: el objetivo del camino. Sin EBIT base, o con un margen propio que no
 * supera al de la industria, es el de la industria.
 */
export function growthTargetMargin(
  industryMargin: string,
  baseRevenue: string,
  baseEbit: string | null,
): GrowthTargetMargin {
  const industry = parseDecimal(industryMargin, "industryMargin");
  const revenue = parseDecimal(baseRevenue, "baseRevenue");
  if (baseEbit === null || !revenue.gt(ZERO))
    return { value: industryMargin, basis: "industry" };
  const own = divide(
    parseDecimal(baseEbit, "baseEbit"),
    revenue,
    "baseRevenue",
  );
  return own.gt(industry)
    ? {
        value: formatDecimal(own, "ownMargin"),
        basis: "company_above_industry",
      }
    : { value: industryMargin, basis: "industry" };
}
const rationale = z.string().trim().min(1).max(512);
export const revenueMarginSchema = z.object({
  version: z.enum(REVENUE_MARGIN_VERSIONS),
  profileEvidence: z.array(profileEvidenceSchema).min(1).max(100),
  declaredAt: utcTimestampSchema,
  highGrowthYears: z.number().int().min(1).max(19),
  initialRevenueGrowth: engineDecimalSchema,
  revenueRationale: rationale,
  targetMargin: engineDecimalSchema,
  marginConvergenceYears: z.number().int().min(1).max(20),
  targetMarginRationale: rationale,
  financingRationale: rationale,
  lossCarryforward: monetaryFactSchema.nullable(),
  lossOffsetLimit: engineDecimalSchema,
  lossPolicyRationale: rationale,
  employeeEquityAvailableAt: utcTimestampSchema,
  /** Present for app-derived F6-21 runs; older declared snapshots omit it. */
  derivedFrom: z
    .object({
      trajectory: derivedGrowthTrajectorySchema,
      margin: growthMarginReferenceSchema,
    })
    .optional(),
});
export type RevenueMargin = z.infer<typeof revenueMarginSchema>;

/** High growth, linear transition and steady state. No earnings CAGR on losses. */
export function deriveRevenueMargin(
  plan: RevenueMargin,
  baseRevenue: string,
  baseEbit: string | null,
  periodCount: number,
  terminalGrowth: string,
) {
  if (
    baseEbit === null ||
    !parseDecimal(baseRevenue, "baseRevenue").gt(ZERO) ||
    plan.highGrowthYears >= periodCount ||
    plan.marginConvergenceYears > periodCount
  )
    throw new ValuationPolicyError(
      "policy_check_failed",
      "Revenue-to-margin needs positive sales, operating income and separate growth and transition horizons.",
      ["revenueMargin", "baseRevenue"],
    );
  const current = divide(
    parseDecimal(baseEbit, "baseEbit"),
    parseDecimal(baseRevenue, "baseRevenue"),
    "baseRevenue",
  );
  const target = parseDecimal(plan.targetMargin, "targetMargin");
  const initial = parseDecimal(
    plan.initialRevenueGrowth,
    "initialRevenueGrowth",
  );
  const stable = parseDecimal(terminalGrowth, "terminalGrowth");
  const nearTerm = nearTermGrowthOf(plan.derivedFrom?.trajectory);
  return {
    currentMargin: formatDecimal(current, "currentMargin"),
    targetMargin: plan.targetMargin,
    periodMargins: Array.from({ length: periodCount }, (_, i) =>
      formatDecimal(
        i + 1 >= plan.marginConvergenceYears
          ? target
          : current.plus(
              target
                .minus(current)
                .times(
                  divide(
                    parseDecimal(String(i + 1), "year"),
                    parseDecimal(String(plan.marginConvergenceYears), "years"),
                    "years",
                  ),
                ),
            ),
        "margin",
      ),
    ),
    periodGrowth: Array.from({ length: periodCount }, (_, i) =>
      formatDecimal(
        nearTerm?.[i] !== undefined
          ? parseDecimal(nearTerm[i]!, `nearTermGrowth.${i}`)
          : i < plan.highGrowthYears
            ? initial
            : initial.plus(
                stable
                  .minus(initial)
                  .times(
                    divide(
                      parseDecimal(
                        String(i + 1 - plan.highGrowthYears),
                        "year",
                      ),
                      parseDecimal(
                        String(periodCount - plan.highGrowthYears),
                        "years",
                      ),
                      "years",
                    ),
                  ),
              ),
        "growth",
      ),
    ),
  };
}

/** An explicit simplified tax pool, never an immediate refund on operating losses. */
export function computeLossTax(
  ebit: Dec,
  openingLoss: Dec,
  taxRate: Dec,
  offsetLimit: Dec,
) {
  const used = ebit.gt(ZERO)
    ? openingLoss.lte(ebit.times(offsetLimit))
      ? openingLoss
      : ebit.times(offsetLimit)
    : ZERO;
  const taxable = ebit.gt(ZERO) ? ebit.minus(used) : ZERO;
  const closing = ebit.lt(ZERO)
    ? openingLoss.minus(ebit)
    : openingLoss.minus(used);
  const taxes = taxable.times(taxRate);
  return {
    nopat: ebit.minus(taxes),
    closing,
    trace: {
      opening: formatDecimal(openingLoss, "openingLoss"),
      used: formatDecimal(used, "lossUsed"),
      closing: formatDecimal(closing, "closingLoss"),
      taxableIncome: formatDecimal(taxable, "taxableIncome"),
      taxes: formatDecimal(taxes, "taxes"),
    },
  };
}

export function revenueMarginMismatches(input: ValuationInput): string[] {
  const plan = input.revenueMargin;
  if (plan === undefined) return ["revenueMargin"];
  const paths: string[] = [];
  if (input.cycleNormalization !== undefined) paths.push("cycleNormalization");
  if (input.knowledge.knowledgeBasis !== "public_availability")
    paths.push("knowledge.knowledgeBasis");
  if (input.asOf > input.knowledge.effectiveAt.slice(0, 10))
    paths.push("knowledge.effectiveAt");
  const cutoff = Math.min(
    Date.parse(input.knowledge.knownAt ?? `${input.asOf}T23:59:59.999Z`),
    Date.parse(input.knowledge.effectiveAt),
  );
  for (const key of ["declaredAt", "employeeEquityAvailableAt"] as const)
    if (Date.parse(plan[key]) > cutoff) paths.push(`revenueMargin.${key}`);
  const loss = plan.lossCarryforward;
  if (
    loss === null ||
    loss.currency !== input.currency ||
    loss.asOf !== input.baseRevenue.asOf ||
    Date.parse(loss.availableAt) > cutoff ||
    loss.sourceDocumentId === null ||
    parseDecimal(loss.value, "lossCarryforward").lt(ZERO)
  )
    paths.push("revenueMargin.lossCarryforward");
  const offset = parseDecimal(plan.lossOffsetLimit, "lossOffsetLimit");
  if (offset.lt(0) || offset.gt(1)) paths.push("revenueMargin.lossOffsetLimit");
  if (plan.derivedFrom !== undefined) {
    const { trajectory, margin } = plan.derivedFrom;
    const recalculated = deriveGrowthTrajectory(
      trajectory.revenueHistory,
      input.terminal.growth,
      trajectory.version === CONSENSUS_GROWTH_TRAJECTORY_VERSION
        ? trajectory.consensus
        : undefined,
    );
    if (
      trajectory.version === CONSENSUS_GROWTH_TRAJECTORY_VERSION &&
      trajectory.consensus.status === "used" &&
      !consensusDecisionHolds({
        consensus: trajectory.consensus,
        historyEnd: trajectory.revenueHistory[0]!.fiscalYearEnd,
        baseAsOf: input.baseRevenue.asOf,
        run: {
          asOf: input.asOf,
          knownAt: input.knowledge.knownAt ?? input.knowledge.effectiveAt,
          currency: input.currency,
        },
      })
    )
      paths.push("revenueMargin.derivedFrom.trajectory.consensus");
    if (
      recalculated.status !== "ready" ||
      computeContentHash(recalculated.trajectory) !==
        computeContentHash(trajectory) ||
      !parseDecimal(plan.initialRevenueGrowth, "initialRevenueGrowth").eq(
        parseDecimal(trajectory.initialRevenueGrowth, "initialRevenueGrowth"),
      ) ||
      plan.highGrowthYears !== trajectory.highGrowthYears ||
      plan.marginConvergenceYears !== trajectory.marginConvergenceYears ||
      input.periods.length !== trajectory.explicitYears ||
      trajectory.revenueHistory[0]?.fiscalYearEnd !== input.baseRevenue.asOf ||
      !parseDecimal(trajectory.revenueHistory[0]!.value, "revenueHistory.0").eq(
        parseDecimal(input.baseRevenue.value, "baseRevenue"),
      )
    )
      paths.push("revenueMargin.derivedFrom.trajectory");
    const expectedTarget =
      plan.version === REVENUE_MARGIN_VERSION
        ? growthTargetMargin(
            margin.value,
            input.baseRevenue.value,
            input.normalization.base.ebitAdjusted,
          ).value
        : margin.value;
    if (
      !parseDecimal(plan.targetMargin, "targetMargin").eq(
        parseDecimal(expectedTarget, "expectedTargetMargin"),
      ) ||
      Date.parse(margin.availableAt) > cutoff ||
      (input.knowledge.knowledgeBasis === "system_recorded" &&
        Date.parse(margin.recordedAt) > cutoff)
    )
      paths.push("revenueMargin.derivedFrom.margin");
  }
  if (
    plan.profileEvidence.some(
      (item) => item.legalEntityId !== input.subject.legalEntityId,
    )
  )
    paths.push("revenueMargin.profileEvidence");
  else {
    const selection = selectValuationMethod({
      legalEntityId: input.subject.legalEntityId,
      knowledge: input.knowledge,
      evidence: plan.profileEvidence,
      fcffInputsComplete: true,
      growthFcffMissingInputs: [],
    });
    if (
      selection.status !== "selected" ||
      selection.assetProfile !== input.assetProfile ||
      selection.recommendedMethod !== input.method ||
      computeContentHash(selection) !==
        computeContentHash(input.assessment.selection)
    )
      paths.push("assessment.selection");
  }
  const derived = deriveRevenueMargin(
    plan,
    input.baseRevenue.value,
    input.normalization.base.ebitAdjusted,
    input.periods.length,
    input.terminal.growth,
  );
  if (
    !parseDecimal(plan.targetMargin, "targetMargin").gt(0) ||
    parseDecimal(plan.targetMargin, "targetMargin").gt(1)
  )
    paths.push("revenueMargin.targetMargin");
  // Una tasa por debajo de la terminal sólo vale si la publica el consenso.
  if (
    (nearTermGrowthOf(plan.derivedFrom?.trajectory) === null &&
      parseDecimal(plan.initialRevenueGrowth, "growth").lt(
        parseDecimal(input.terminal.growth, "terminalGrowth"),
      )) ||
    parseDecimal(input.terminal.growth, "growth").lt(0)
  )
    paths.push("revenueMargin.initialRevenueGrowth");
  if (
    plan.version === "revenue-margin-1.0.0" &&
    input.assetProfile === "loss_making" &&
    !parseDecimal(input.normalization.base.ebitAdjusted!, "baseEbit").lt(0)
  )
    paths.push("normalization.base.ebitAdjusted");
  input.periods.forEach((period, i) => {
    if (
      !parseDecimal(period.ebitMargin, "margin").eq(
        parseDecimal(derived.periodMargins[i]!, "margin"),
      )
    )
      paths.push(`periods.${i}.ebitMargin`);
    if (
      !parseDecimal(period.revenueGrowth, "growth").eq(
        parseDecimal(derived.periodGrowth[i]!, "growth"),
      )
    )
      paths.push(`periods.${i}.revenueGrowth`);
    if (period.reinvestment.convention !== "sales_to_capital")
      paths.push(`periods.${i}.reinvestment`);
    if (
      parseDecimal(period.taxRate, "taxRate").lt(0) ||
      parseDecimal(period.taxRate, "taxRate").gt(1)
    )
      paths.push(`periods.${i}.taxRate`);
    const previous =
      i === 0 ? input.baseRevenue.asOf : input.periods[i - 1]!.periodEnd;
    const days =
      (Date.parse(period.periodEnd) - Date.parse(previous)) / 86400000;
    if (days < 350 || days > 380) paths.push(`periods.${i}.periodEnd`);
  });
  if (
    !parseDecimal(input.terminal.ebitMargin, "margin").eq(
      parseDecimal(plan.targetMargin, "margin"),
    )
  )
    paths.push("terminal.ebitMargin");
  if (
    parseDecimal(input.terminal.taxRate, "taxRate").lt(0) ||
    parseDecimal(input.terminal.taxRate, "taxRate").gt(1)
  )
    paths.push("terminal.taxRate");
  return paths.slice(0, 32);
}
