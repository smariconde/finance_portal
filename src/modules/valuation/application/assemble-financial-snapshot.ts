import type { ValuationSnapshotRequest } from "./assemble-valuation-snapshot";
import type { FinancialFilingEvidence } from "../domain/financial-filing-evidence";
import type { ValuationSnapshotGap } from "../domain/valuation-job";
import {
  sharesOutstandingAt,
  employeeOptionsXbrlAt,
  employeeOptionMarketAt,
  deriveEmployeeEquity,
  EMPLOYEE_EQUITY_CLAIM_VERSION,
  EMPLOYEE_OPTIONS_NOT_SUBTRACTED_VERSION,
  type EmployeeEquityDecision,
  type EmployeeOptionMarket,
} from "../domain/employee-equity-claim";
import {
  DECIMAL_POLICY,
  ONE,
  ZERO,
  divide,
  parseDecimal,
} from "../domain/decimal-policy";
import {
  DERIVED_EXCESS_RETURN_ENGINE_VERSION,
  DERIVED_EXCESS_RETURN_METHODOLOGY_VERSION,
  excessReturnInputSchema,
  type ExcessReturnInput,
} from "../domain/excess-return-input";
import { DERIVED_FINANCIAL_EQUITY_VERSION } from "../domain/derived-financial-equity";

export const FINANCIAL_SNAPSHOT_ASSEMBLY_VERSION = "financial-snapshot-1.0.0";

export type FinancialSnapshotResult =
  | { readonly status: "assembled"; readonly input: ExcessReturnInput }
  | { readonly status: "not_assembled"; readonly gap: ValuationSnapshotGap };

export function assembleFinancialSnapshot(
  request: ValuationSnapshotRequest & {
    readonly filing: FinancialFilingEvidence | null;
  },
): FinancialSnapshotResult {
  const { assessment } = request;
  if (
    assessment.selection.status !== "selected" ||
    assessment.selection.recommendedMethod !== "excess_return"
  )
    return { status: "not_assembled", gap: "method_not_derived" };
  // La comparación de esta rama no lleva el precio de un ADS a la acción
  // subyacente: sin esa conversión, valuarlo daría un múltiplo falso.
  if (request.subject.depositaryRatio !== undefined)
    return { status: "not_assembled", gap: "method_not_derived" };
  if (request.subject.securityId === null)
    return { status: "not_assembled", gap: "security_missing" };
  const equity = assessment.financialEquity;
  const risk = assessment.financialRisk;
  if (equity?.status !== "ready")
    return { status: "not_assembled", gap: "financial_base_unavailable" };
  if (risk?.status !== "ready")
    return { status: "not_assembled", gap: "cost_of_capital_unavailable" };
  const filing = request.filing;
  if (filing === null || filing.fiscalYearEnd !== equity.fiscalYearEnd)
    return {
      status: "not_assembled",
      gap: "financial_filing_evidence_missing",
    };

  const knownAt = request.query.knownAt ?? request.query.effectiveAt;
  const asOf = request.prices.closes
    .map((close) => close.marketDate)
    .filter((date) => date <= knownAt.slice(0, 10))
    .sort()
    .at(-1);
  if (asOf === undefined)
    return { status: "not_assembled", gap: "market_unavailable" };
  const ageDays = (date: string) =>
    (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) /
    86_400_000;
  if (ageDays(equity.fiscalYearEnd) < 0 || ageDays(equity.fiscalYearEnd) > 540)
    return { status: "not_assembled", gap: "financial_base_stale" };
  const shares = sharesOutstandingAt(request.shareCounts, { asOf, knownAt });
  if (shares === null || ageDays(shares.asOf) > 180)
    return { status: "not_assembled", gap: "shares_outstanding_unavailable" };
  const accepted =
    request.employeeEquity?.proposal.outcome === "accepted" &&
    request.employeeEquity.proposal.fiscalYearEnd === equity.fiscalYearEnd &&
    request.employeeEquity.proposal.transcription !== null &&
    request.employeeEquity.proposal.respondedModel !== null
      ? request.employeeEquity
      : null;
  const xbrl = employeeOptionsXbrlAt(request.employeeOptionFacts ?? [], {
    fiscalYearEnd: equity.fiscalYearEnd,
    knownAt,
    sourceId: request.fundamentalsSourceId,
  });
  // Sin transcripción ni XBRL las opciones no se restan y se dice, como en el
  // FCFF (`F6-16`): Berkshire no paga en acciones (`F6-50`).
  const decision: EmployeeEquityDecision =
    accepted !== null
      ? {
          basis: "ai_proposal",
          proposalId: accepted.proposal.proposalId,
          accessionNumber: accepted.proposal.accessionNumber,
          fiscalYearEnd: accepted.proposal.fiscalYearEnd,
          taskVersion: accepted.proposal.taskVersion,
          promptVersion: accepted.proposal.promptVersion,
          policyVersion: accepted.proposal.policyVersion,
          extractVersion: accepted.proposal.extractVersion,
          respondedModel: accepted.proposal.respondedModel!,
          evidenceSha256: accepted.evidence.sha256,
          transcription: accepted.proposal.transcription!,
        }
      : (xbrl ?? {
          basis: "not_subtracted",
          version: EMPLOYEE_OPTIONS_NOT_SUBTRACTED_VERSION,
          fiscalYearEnd: equity.fiscalYearEnd,
          reason: "no_transcription_or_xbrl",
        });
  const outstanding =
    decision.basis === "ai_proposal"
      ? decision.transcription.optionsStatus === "outstanding"
      : decision.basis === "xbrl_same_10k" && decision.weightedStrike !== null;
  let market: EmployeeOptionMarket | null = null;
  if (outstanding) {
    const result = employeeOptionMarketAt({
      subjectId: request.subject.securityId,
      asOf,
      sourceId: request.prices.sourceId,
      closes: request.prices.closes,
      events: request.prices.events,
    });
    if ("reason" in result)
      return { status: "not_assembled", gap: "market_unavailable" };
    market = result;
  }
  const sharesOutstanding = {
    asOf: shares.asOf,
    availableAt: shares.availableAt,
    sourceId: request.fundamentalsSourceId,
    sourceDocumentId: shares.sourceDocumentId,
    observationId: shares.observationId,
    qualityFlags: [],
    value: shares.value,
    unit: "shares" as const,
  };
  const riskFree = risk.risk.riskFree!;
  const employeeEquity = {
    version: EMPLOYEE_EQUITY_CLAIM_VERSION,
    decision,
    sharesOutstanding,
    market,
    derived: deriveEmployeeEquity({
      decision,
      sharesOutstanding,
      market,
      riskFree: riskFree.value,
    }),
  };
  const roe = parseDecimal(equity.roe, "roe");
  const beta = parseDecimal(risk.equityBeta.value, "beta");
  const ke = parseDecimal(riskFree.value, "riskFree")
    .plus(parseDecimal(risk.risk.matureErp!.value, "erp"))
    .plus(parseDecimal(risk.risk.countryRiskPremium!.value, "crp"));
  if (
    !roe.gt(ZERO) ||
    !ke.gt(ZERO) ||
    parseDecimal(riskFree.value, "riskFree").lt(ZERO)
  )
    return { status: "not_assembled", gap: "financial_base_unavailable" };
  const periods = Array.from({ length: 10 }, (_, index) => {
    const fraction = divide(
      parseDecimal(String(index + 1), "year"),
      parseDecimal("10", "horizon"),
      "horizon",
    );
    return {
      roe: roe.plus(ke.minus(roe).times(fraction)).toString(),
      payout: filing.payout,
      equityBeta: beta.plus(ONE.minus(beta).times(fraction)).toString(),
    };
  });
  // The first explicit year uses the measured ROE and the published beta.
  periods[0] = {
    ...periods[0]!,
    roe: equity.roe,
    equityBeta: risk.equityBeta.value,
  };
  const terminalGrowth = parseDecimal(riskFree.value, "riskFree").lt(ke)
    ? riskFree.value
    : "0";
  const input = excessReturnInputSchema.parse({
    method: "excess_return",
    engineVersion: DERIVED_EXCESS_RETURN_ENGINE_VERSION,
    methodologyVersion: DERIVED_EXCESS_RETURN_METHODOLOGY_VERSION,
    decimalPolicy: DECIMAL_POLICY,
    subject: {
      ...request.subject,
      securityId: request.subject.securityId,
      depositaryProgramId: null,
    },
    asOf,
    currency: equity.commonBookEquity.currency,
    knowledge: request.query,
    assetProfile: assessment.selection.assetProfile,
    profileEvidence: assessment.evidence,
    commonBookEquity: equity.commonBookEquity,
    derivedFinancial: {
      version: DERIVED_FINANCIAL_EQUITY_VERSION,
      commonIncome: equity.commonIncome,
      priorBook: equity.priorBook,
      commonDividends: filing.commonDividends,
      netRepurchases: filing.netRepurchases,
      payout: filing.payout,
      ...(filing.payoutBasis === undefined
        ? {}
        : { payoutBasis: filing.payoutBasis }),
      roe: equity.roe,
      equityBeta: risk.equityBeta,
      filingSourceDocumentId: filing.sourceDocumentId,
      filingAvailableAt: filing.availableAt,
    },
    risk: risk.risk,
    employeeEquity,
    // Sin opciones que leer, lo que se sabe es lo que el 10-K del ejercicio dijo.
    employeeEquityAvailableAt:
      accepted?.proposal.proposedAt ??
      xbrl?.optionsOutstanding.availableAt ??
      filing.availableAt,
    financialReview: {
      regulatoryCapital: filing.regulatoryCapital,
      assetQuality: filing.assetQuality,
      cleanSurplus: filing.cleanSurplus,
    },
    assumptions: {
      rationale:
        filing.payoutBasis === undefined
          ? `Ten-year convergence of reported common ROE to equity cost; filing distributions imply payout ${filing.payout}.`
          : `Ten-year convergence of reported common ROE to equity cost; three fiscal years of filing distributions imply payout ${filing.payoutBasis.ratio}${filing.payoutBasis.payoutCapped ? ", capped at 1" : ""}.`,
      periods,
      terminal: { roe: ke.toString(), growth: terminalGrowth, equityBeta: "1" },
    },
    scenarios: null,
    sensitivity: null,
  });
  return { status: "assembled", input };
}
