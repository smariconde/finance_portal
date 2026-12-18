import "server-only";

import {
  parseChatId,
  TELEGRAM_CHAT_ID_VARIABLE,
} from "@/modules/notifications/application/telegram-message";
import { getSourceEgressFetch } from "@/server/egress/get-source-egress-fetch";

/** Un mensaje por vez: no hay ritmo que cuidar más allá del tope diario. */
const TELEGRAM_PACING = Object.freeze({ minIntervalMs: 1000, maxRequests: 1 });

/** El token lo lee la puerta; acá sólo se pregunta si hay uno. */
const TELEGRAM_TOKEN_VARIABLE = "TELEGRAM_BOT_TOKEN";

/**
 * El `chat_id` del owner, o `null` sin `TELEGRAM_BOT_TOKEN` o sin un
 * `TELEGRAM_CHAT_ID` entero: sin eso no se manda nada (ADR 0092).
 */
export function telegramChatId(
  environment: NodeJS.ProcessEnv = process.env,
): string | null {
  const configured =
    (environment[TELEGRAM_TOKEN_VARIABLE]?.trim() ?? "").length > 0;
  return configured
    ? parseChatId(environment[TELEGRAM_CHAT_ID_VARIABLE])
    : null;
}

/** El egress medido de `telegram-bot`, un mensaje por llamada. */
export function telegramEgressFetch() {
  return getSourceEgressFetch(TELEGRAM_PACING);
}
