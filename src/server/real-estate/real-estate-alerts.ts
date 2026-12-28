import "server-only";

import {
  deliverRealEstateAlerts,
  type AlertDeliveryOutcome,
} from "@/modules/real-estate/application/real-estate-alert-delivery";
import type { EvaluationPayload } from "@/modules/real-estate/application/real-estate-evaluation";
import {
  productionBaseUrl,
  telegramChatId,
  telegramEgressFetch,
} from "@/server/notifications/telegram";
import { getAlertDeliveryStore } from "@/server/persistence/get-alert-delivery-store";

/**
 * Las alertas de una corrida recién publicada (`F15-04`, ADR 0092). Sin token
 * o sin `chat_id` no hace nada ni toca la base. Nunca tira: lo llama el worker
 * de la evaluación después de publicar, y una alerta que falla no puede
 * deshacer la corrida.
 */
export async function deliverAlertsForRun(run: {
  readonly runId: string;
  readonly evaluatedAt: string;
  readonly payload: EvaluationPayload;
}): Promise<AlertDeliveryOutcome | null> {
  const environment = process.env;
  const chatId = telegramChatId(environment);
  try {
    const outcome = await deliverRealEstateAlerts(run, {
      store: getAlertDeliveryStore(),
      fetch: telegramEgressFetch(),
      chatId,
      baseUrl: productionBaseUrl(environment),
      now: () => new Date().toISOString(),
    });
    if (outcome.status !== "unconfigured")
      console.info(
        `real estate alerts status=${outcome.status}${"lineCount" in outcome ? ` lines=${outcome.lineCount}` : ""}${"failure" in outcome && outcome.failure !== null ? ` failure=${outcome.failure}` : ""}`,
      );
    return outcome;
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer un host o SQL (`TM-02`).
    console.error(
      "real estate alerts failed",
      error instanceof Error ? error.name : typeof error,
    );
    return null;
  }
}
