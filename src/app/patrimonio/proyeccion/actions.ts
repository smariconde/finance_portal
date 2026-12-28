"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import type { SaveProjectionResult } from "@/modules/wealth/application/wealth-projection-store";
import {
  WEALTH_PROJECTION_VERSION,
  wealthProjectionSchema,
} from "@/modules/wealth/domain/wealth-projection";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getWealthProjectionStore } from "@/server/persistence/trading/get-wealth-projection-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

export type SaveProjectionActionResult =
  | SaveProjectionResult
  | { readonly state: "invalid" | "unavailable" }
  | { readonly state: "error"; readonly reference: string };

const requestSchema = z
  .object({
    baseRevision: z.number().int().positive().nullable(),
    plan: wealthProjectionSchema,
  })
  .strict();

/**
 * Guarda los supuestos y objetivos como otra revisión (`TM-03`). El log lleva la
 * referencia y el código, nunca un número.
 */
export async function saveProjection(
  input: unknown,
): Promise<SaveProjectionActionResult> {
  if (!servesWealthAccounts(await getRequestConfigHealth())) {
    return { state: "unavailable" };
  }
  const request = requestSchema.safeParse(input);
  if (!request.success) return { state: "invalid" };
  try {
    const result = await getWealthProjectionStore().save({
      ...request.data,
      version: WEALTH_PROJECTION_VERSION,
      recordedAt: new Date().toISOString(),
    });
    if (result.state === "saved") revalidatePath("/patrimonio/proyeccion");
    return result;
  } catch (error) {
    const reference = randomUUID();
    console.error(
      "wealth projection save failed",
      reference,
      safeErrorSummary(error),
    );
    return { state: "error", reference };
  }
}
