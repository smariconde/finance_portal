import "server-only";

import type { RefreshResult } from "@/modules/owner-mcp/application/wealth-records";
import {
  stepWealthSync,
  type WealthSyncStep,
} from "@/modules/wealth/application/wealth-sync-service";
import { getTradingEgressFetch } from "@/server/egress/get-trading-egress-fetch";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { savingsIssues } from "@/server/savings/savings-history";

import { iolRightsBlockedBy, rightsBlockedBy } from "./iol-connection";
import { readableHolders } from "./wealth-portfolio";

/** Los clientes MCP cortan una llamada al minuto: lo que falte va en la próxima. */
const ASSISTANT_BUDGET_MS = 35_000;

/** Un paso de la puesta al día, con quién se puede leer ahora. */
export async function stepStoredWealth(input: {
  readonly retryBefore: string | null;
  /** Los emisores son unos diez minutos por semana: sólo con la página abierta. */
  readonly issuers: boolean;
}): Promise<WealthSyncStep> {
  const now = () => new Date().toISOString();
  return stepWealthSync(
    {
      egress: getTradingEgressFetch(),
      store: getWealthAccountStore(),
      now,
      alsoHeld: savingsIssues,
    },
    {
      ...(await readableHolders(now())),
      readsFunds: rightsBlockedBy("cafci-planilla").length === 0,
      readsIssuers:
        input.issuers &&
        (["cnv-emisoras", "fix-scr"] as const).every(
          (sourceId) => rightsBlockedBy(sourceId).length === 0,
        ),
      retryBefore: input.retryBefore,
    },
  );
}

/**
 * `refresh_accounts` (`F16-10`): los mismos pasos que da la página, seguidos, hasta
 * que no falte nada o se acabe el tiempo de una llamada. No reintenta una falla.
 */
export async function refreshForAssistant(): Promise<RefreshResult> {
  const nothing = { read: 0, failures: [] };
  if (
    iolRightsBlockedBy("mcp").length > 0 ||
    (await readableHolders(new Date().toISOString())).holderIds.length === 0
  ) {
    return { state: "no_connection", ...nothing };
  }
  const deadline = Date.now() + ASSISTANT_BUDGET_MS;
  const failures = new Map<string, RefreshResult["failures"][number]>();
  let read = 0;
  const finish = (state: RefreshResult["state"]): RefreshResult => ({
    state,
    read,
    failures: [...failures.values()],
  });
  while (Date.now() < deadline) {
    const step = await stepStoredWealth({ retryBefore: null, issuers: false });
    if (step.state === "fresh") return finish("up_to_date");
    if (step.state === "busy") return finish("busy");
    if (step.outcome === "succeeded") read += 1;
    else {
      const { part, code } = step;
      failures.set(`${part}:${code}`, { part, code });
    }
  }
  return finish("in_progress");
}
