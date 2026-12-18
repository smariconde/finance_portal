import type { EgressFetch } from "@/modules/ingestion/application/egress-fetch";

/**
 * Un mensaje al bot del owner (ADR 0092). Lo usan las alertas de inmuebles
 * (`F15-04`) y las de transferencia de la base (`F15-05`). La puerta agrega el
 * token (`env_path`): acá sólo viajan el `chat_id` y el texto.
 */
export const TELEGRAM_SOURCE_ID = "telegram-bot";
export const TELEGRAM_SEND_URL = "https://api.telegram.org/sendMessage";
export const TELEGRAM_CHAT_ID_VARIABLE = "TELEGRAM_CHAT_ID";

/** Un `chat_id` de Telegram: un entero, negativo en un grupo. */
const CHAT_ID_PATTERN = /^-?\d{1,20}$/u;

export function parseChatId(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return CHAT_ID_PATTERN.test(trimmed) ? trimmed : null;
}

/** El código de una falla de envío: el tipo del error o el estado HTTP. */
export function telegramFailureOf(cause: unknown): string {
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: unknown }).code;
    return typeof code === "string" && /^[a-z_]{1,64}$/u.test(code)
      ? code
      : cause.name;
  }
  return typeof cause;
}

/** Manda `text` en HTML. `null` si Telegram respondió 200, si no la falla. */
export async function sendTelegramMessage(input: {
  readonly fetch: EgressFetch;
  readonly chatId: string;
  readonly text: string;
}): Promise<string | null> {
  const body = new TextEncoder().encode(
    JSON.stringify({
      chat_id: input.chatId,
      text: input.text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    }),
  );
  try {
    const response = await input.fetch({
      sourceId: TELEGRAM_SOURCE_ID,
      url: TELEGRAM_SEND_URL,
      method: "POST",
      body,
      contentType: "application/json",
    });
    return response.status === 200 ? null : `http_${response.status}`;
  } catch (cause) {
    return telegramFailureOf(cause);
  }
}
