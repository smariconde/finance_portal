import "server-only";

import type { PolicyRevision } from "@/modules/wealth/application/wealth-policy-store";
import {
  readPlanStatus,
  routeContribution,
  type Contribution,
  type ContributionRoute,
  type PlanBlock,
  type PlanStatus,
  type RouteBlock,
} from "@/modules/wealth/domain/contribution-router";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import type { OperatingCurrency } from "@/modules/wealth/domain/wealth-holder";
import { getWealthPolicyStore } from "@/server/persistence/trading/get-wealth-policy-store";

import { loadDollarNotes } from "./fixed-income";
import type { HolderScope } from "./holder-scope";
import { loadWealthView } from "./wealth-portfolio";

export type PlanView = {
  readonly hasHolders: boolean;
  /** Las monedas en que opera alguna cuenta. */
  readonly currencies: readonly OperatingCurrency[];
  /** La lectura más vieja de las cuentas. */
  readonly capturedAt: string | null;
  readonly missing: readonly string[];
  /** La vigente primero. */
  readonly revisions: readonly PolicyRevision[];
  /** `null` sin política. */
  readonly status: PlanStatus | { readonly blocked: PlanBlock } | null;
};

/** El plan contra lo guardado (`F16-05`). No habla con IOL. */
export async function loadPlanView(
  now: string,
  scope: HolderScope = null,
): Promise<PlanView> {
  const [view, revisions] = await Promise.all([
    loadWealthView(null, now, { withCompanies: false, scope }),
    getWealthPolicyStore().listRevisions(),
  ]);
  const { portfolio } = view;
  const policy = revisions[0]?.policy;
  const captures = portfolio.accounts
    .flatMap(({ capturedAt }) => (capturedAt === null ? [] : [capturedAt]))
    .sort();
  return {
    hasHolders: view.holders.length > 0,
    currencies: (["USD", "ARS"] as const).filter((currency) =>
      view.holders.some((holder) => holder.currency === currency),
    ),
    capturedAt: captures[0] ?? null,
    missing: portfolio.missing,
    revisions,
    status:
      policy === undefined
        ? null
        : readPlanStatus({ portfolio, policy, on: buenosAiresDay(now) }),
  };
}

export async function routeStored(
  contribution: Contribution,
  now: string,
  scope: HolderScope = null,
): Promise<ContributionRoute | { readonly blocked: RouteBlock | "no_policy" }> {
  const [view, [current]] = await Promise.all([
    loadWealthView(null, now, { withCompanies: false, scope }),
    getWealthPolicyStore().listRevisions(),
  ]);
  if (current === undefined) return { blocked: "no_policy" };
  const { policy } = current;
  return routeContribution({
    portfolio: view.portfolio,
    policy,
    holders: view.holders,
    notes: policy.classes.some(({ key }) => key === "corporate_bond")
      ? await loadDollarNotes(now)
      : null,
    contribution,
    on: buenosAiresDay(now),
  });
}
