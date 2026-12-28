import "server-only";

import { sendTelegramMessage } from "@/modules/notifications/application/telegram-message";
import { deliverNewWealthAlerts } from "@/modules/wealth/application/wealth-alert-delivery";
import { iolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import { wealthAlerts } from "@/modules/wealth/domain/wealth-alerts";
import {
  productionBaseUrl,
  telegramChatId,
  telegramEgressFetch,
} from "@/server/notifications/telegram";
import { getWealthAlertStore } from "@/server/persistence/trading/get-wealth-alert-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";
import { safeErrorSummary } from "@/server/trading/safe-error";

import { loadScopedFlows } from "./flows";
import { loadIdleCash } from "./idle-cash";
import { loadPlanView } from "./plan";

/**
 * Los avisos de las cuentas (`F16-10`), después de ponerlas al día. Sin bot no lee
 * nada. Nunca tira: corre en `after()` y un aviso que falla no rompe la lectura.
 */
export async function deliverWealthAlerts(): Promise<void> {
  const chatId = telegramChatId();
  if (chatId === null) return;
  const now = new Date().toISOString();
  try {
    const [holders, flows, plan, idle] = await Promise.all([
      getWealthHolderStore().listHolders(),
      loadScopedFlows(now, null),
      loadPlanView(now),
      loadIdleCash(null, now),
    ]);
    const outcome = await deliverNewWealthAlerts(
      wealthAlerts({
        payments: flows.payments,
        limits:
          plan.status === null || "blocked" in plan.status
            ? []
            : plan.status.limits,
        accounts: holders.map(({ holderId, connections: { mcp } }) => ({
          holderId,
          connection: iolConnectionStatus(mcp, now),
          authorizedAt: mcp?.authorizedAt ?? null,
        })),
        idle,
        now,
      }),
      {
        store: getWealthAlertStore(),
        send: (text) =>
          sendTelegramMessage({ fetch: telegramEgressFetch(), chatId, text }),
        baseUrl: productionBaseUrl(),
        now,
      },
    );
    if (outcome.status !== "nothing_new") {
      console.info(
        `wealth alerts status=${outcome.status} count=${outcome.count}${outcome.failure === null ? "" : ` failure=${outcome.failure}`}`,
      );
    }
  } catch (error) {
    console.error("wealth alerts failed", safeErrorSummary(error));
  }
}
