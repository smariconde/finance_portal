"use server";

import { randomUUID } from "node:crypto";

import { afterResponse } from "@/server/transfer/after-response";
import { z } from "zod";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { safeErrorSummary } from "@/server/trading/safe-error";
import { deliverWealthAlerts } from "@/server/wealth/alerts";
import { iolRightsBlockedBy } from "@/server/wealth/iol-connection";
import { stepStoredWealth } from "@/server/wealth/refresh";

/**
 * Un paso de la puesta al día (`F16-03`, `TM-03`). El navegador no nombra ni un
 * titular ni una cuenta: sólo hasta cuándo reintentar lo que falló, y ese
 * instante se lo dio este servidor, y si toca leer emisores. Vuelve un estado, nunca un importe.
 */
const inputSchema = z
  .object({
    retryBefore: z.iso.datetime().nullable(),
    /** Los emisores van aparte: su primera lectura son unos diez minutos. */
    issuers: z.boolean(),
  })
  .strict();

export type SyncWealthResult =
  | {
      readonly state: "fresh" | "busy" | "stepped";
      /** El reloj del servidor: con él se pide un reintento. */
      readonly at: string;
    }
  | { readonly state: "invalid" | "unavailable" }
  | { readonly state: "error"; readonly reference: string };

export async function syncWealth(input: unknown): Promise<SyncWealthResult> {
  const health = await getRequestConfigHealth();
  if (!servesWealthAccounts(health) || iolRightsBlockedBy("mcp").length > 0) {
    return { state: "unavailable" };
  }
  const request = inputSchema.safeParse(input);
  if (!request.success) return { state: "invalid" };
  try {
    const step = await stepStoredWealth({
      ...request.data,
    });
    // Con las cuentas al día; los emisores no cambian ningún aviso.
    if (step.state === "fresh" && !request.data.issuers)
      afterResponse(() => deliverWealthAlerts());
    return { state: step.state, at: new Date().toISOString() };
  } catch (error) {
    const reference = randomUUID();
    console.error("wealth sync failed", reference, safeErrorSummary(error));
    return { state: "error", reference };
  }
}
