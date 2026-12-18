import "server-only";

import {
  deliverRealEstateAlerts,
  parseChatId,
  TELEGRAM_CHAT_ID_VARIABLE,
  type AlertDeliveryOutcome,
} from "@/modules/real-estate/application/real-estate-alert-delivery";
import type { EvaluationPayload } from "@/modules/real-estate/application/real-estate-evaluation";
import { getSourceEgressFetch } from "@/server/egress/get-source-egress-fetch";
import { getAlertDeliveryStore } from "@/server/persistence/get-alert-delivery-store";

/** Un mensaje por corrida: no hay ritmo que cuidar más allá del tope diario. */
const TELEGRAM_PACING = Object.freeze({ minIntervalMs: 1000, maxRequests: 1 });

/** El token lo lee la puerta; acá sólo se pregunta si hay uno. */
const TELEGRAM_TOKEN_VARIABLE = "TELEGRAM_BOT_TOKEN";

/**
 * `https://<dominio de Production>`, el de las fichas en el mensaje. Vercel lo
 * expone como variable de sistema; fuera de Vercel no hay enlace.
 */
function productionBaseUrl(environment: NodeJS.ProcessEnv): string | null {
  const host = environment.VERCEL_PROJECT_PRODUCTION_URL?.trim().toLowerCase();
  return host && /^[a-z0-9.-]{1,253}$/u.test(host) ? `https://${host}` : null;
}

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
  const configured =
    (environment[TELEGRAM_TOKEN_VARIABLE]?.trim() ?? "").length > 0;
  const chatId = configured
    ? parseChatId(environment[TELEGRAM_CHAT_ID_VARIABLE])
    : null;
  try {
    const outcome = await deliverRealEstateAlerts(run, {
      store: getAlertDeliveryStore(),
      fetch: getSourceEgressFetch(TELEGRAM_PACING),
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
