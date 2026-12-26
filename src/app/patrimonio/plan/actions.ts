"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import type { SavePolicyResult } from "@/modules/wealth/application/wealth-policy-store";
import {
  CONTRIBUTION_SOURCES,
  type ContributionRoute,
  type RouteBlock,
} from "@/modules/wealth/domain/contribution-router";
import { operatingCurrencySchema } from "@/modules/wealth/domain/wealth-holder";
import {
  policyFormSchema,
  policyFromForm,
  policyReasonSchema,
  typedAmountSchema,
  WEALTH_POLICY_VERSION,
} from "@/modules/wealth/domain/wealth-policy";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getWealthPolicyStore } from "@/server/persistence/trading/get-wealth-policy-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { routeStored } from "@/server/wealth/plan";

type Failed =
  | { readonly state: "unavailable" }
  | { readonly state: "error"; readonly reference: string };
export type PolicyActionResult =
  | SavePolicyResult
  | Failed
  | {
      readonly state: "invalid";
      readonly field: string;
      readonly code: string;
    };
export type RouteActionResult =
  | { readonly state: "routed"; readonly route: ContributionRoute }
  | { readonly state: "blocked"; readonly reason: RouteBlock | "no_policy" }
  | { readonly state: "invalid" }
  | Failed;

const revisionSchema = z.number().int().positive();
const saveSchema = z
  .object({
    baseRevision: revisionSchema.nullable(),
    reason: z.string().max(400),
    form: policyFormSchema,
  })
  .strict();
const undoSchema = z.object({ revision: revisionSchema }).strict();
const routeSchema = z
  .object({
    amount: typedAmountSchema,
    currency: operatingCurrencySchema,
    source: z.enum(CONTRIBUTION_SOURCES),
  })
  .strict();

/** El log lleva la referencia y el código, nunca un número del plan. */
async function guarded<T>(
  what: string,
  run: () => Promise<T>,
): Promise<T | Failed> {
  if (!servesWealthAccounts(await getRequestConfigHealth())) {
    return { state: "unavailable" };
  }
  try {
    return await run();
  } catch (error) {
    const reference = randomUUID();
    console.error(`${what} failed`, reference, safeErrorSummary(error));
    return { state: "error", reference };
  }
}

function written(result: SavePolicyResult): SavePolicyResult {
  if (result.state === "saved") revalidatePath("/patrimonio/plan");
  return result;
}

/** Guarda la política como otra revisión, con su motivo (`TM-03`). */
export async function savePolicy(input: unknown): Promise<PolicyActionResult> {
  return guarded<PolicyActionResult>("wealth policy save", async () => {
    const request = saveSchema.safeParse(input);
    if (!request.success) return { state: "invalid", field: "", code: "shape" };
    const parsed = policyFromForm(request.data.form);
    if (!parsed.ok) {
      return { state: "invalid", field: parsed.field, code: parsed.code };
    }
    const reason = policyReasonSchema.safeParse(request.data.reason);
    if (!reason.success) {
      return {
        state: "invalid",
        field: "reason",
        code: reason.error.issues[0]!.message,
      };
    }
    return written(
      await getWealthPolicyStore().save({
        baseRevision: request.data.baseRevision,
        policy: parsed.policy,
        reason: reason.data,
        version: WEALTH_POLICY_VERSION,
        recordedAt: new Date().toISOString(),
      }),
    );
  });
}

export async function undoPolicy(input: unknown): Promise<PolicyActionResult> {
  return guarded<PolicyActionResult>("wealth policy undo", async () => {
    const request = undoSchema.safeParse(input);
    if (!request.success) return { state: "invalid", field: "", code: "shape" };
    return written(
      await getWealthPolicyStore().undo({
        revision: request.data.revision,
        version: WEALTH_POLICY_VERSION,
        recordedAt: new Date().toISOString(),
      }),
    );
  });
}

/** Reparte un aporte sobre lo guardado. No escribe, no opera ni habla con IOL. */
export async function routeNextContribution(
  input: unknown,
): Promise<RouteActionResult> {
  return guarded<RouteActionResult>("wealth contribution", async () => {
    const request = routeSchema.safeParse(input);
    if (!request.success) return { state: "invalid" };
    const route = await routeStored(request.data, new Date().toISOString());
    return "blocked" in route
      ? { state: "blocked", reason: route.blocked }
      : { state: "routed", route };
  });
}
