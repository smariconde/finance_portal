"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { servesWealthAccounts } from "@/modules/configuration/domain/config-health";
import { stepWealthSync } from "@/modules/wealth/application/wealth-sync-service";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getTradingEgressFetch } from "@/server/egress/get-trading-egress-fetch";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { safeErrorSummary } from "@/server/trading/safe-error";
import {
  iolRightsBlockedBy,
  rightsBlockedBy,
} from "@/server/wealth/iol-connection";
import { readableHolders } from "@/server/wealth/wealth-portfolio";

/**
 * Un paso de la puesta al día (`F16-03`, `TM-03`). El navegador no nombra ni un
 * titular ni una cuenta: sólo hasta cuándo reintentar lo que falló, y ese
 * instante se lo dio este servidor. Vuelve un estado, nunca un importe.
 */
const inputSchema = z
  .object({ retryBefore: z.iso.datetime().nullable() })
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
    const now = () => new Date().toISOString();
    const step = await stepWealthSync(
      { egress: getTradingEgressFetch(), store: getWealthAccountStore(), now },
      {
        ...(await readableHolders(now())),
        readsFunds: rightsBlockedBy("cafci-planilla").length === 0,
        readsIssuers: (["cnv-emisoras", "fix-scr"] as const).every(
          (sourceId) => rightsBlockedBy(sourceId).length === 0,
        ),
        retryBefore: request.data.retryBefore,
      },
    );
    return { state: step.state, at: now() };
  } catch (error) {
    const reference = randomUUID();
    console.error("wealth sync failed", reference, safeErrorSummary(error));
    return { state: "error", reference };
  }
}
