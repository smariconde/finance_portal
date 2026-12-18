import "server-only";

import {
  recordTransfer,
  type TransferAlertMemo,
} from "@/modules/database-transfer/application/record-transfer";
import type { TransferScope } from "@/modules/database-transfer/application/transfer-store";
import { sendTelegramMessage } from "@/modules/notifications/application/telegram-message";
import {
  telegramChatId,
  telegramEgressFetch,
} from "@/server/notifications/telegram";
import { getTransferStore } from "@/server/persistence/get-transfer-store";

const memo: TransferAlertMemo = new Map();

/**
 * Suma lo que un request bajó de la base al día (`F15-05`, ADR 0090) y avisa
 * por Telegram al cruzar el 70 % y el 90 % del mes. Corre en `after()`: nunca
 * tira, porque una cuenta que falla no puede tumbar la respuesta, y sólo deja
 * el tipo del error (`TM-02`).
 */
export async function recordDatabaseTransfer(
  scope: TransferScope,
  bytes: number,
): Promise<void> {
  if (!(bytes > 0)) return;
  try {
    const chatId = telegramChatId();
    const outcome = await recordTransfer(
      { scope, bytes },
      {
        store: getTransferStore(),
        send:
          chatId === null
            ? null
            : (text) =>
                sendTelegramMessage({
                  fetch: telegramEgressFetch(),
                  chatId,
                  text,
                }),
        now: () => new Date().toISOString(),
      },
      memo,
    );
    for (const alert of outcome.alerts)
      console.info(
        `db-transfer alert threshold=${alert.thresholdPct} status=${alert.status} month_bytes=${outcome.monthBytes}`,
      );
  } catch (error) {
    console.error(
      "db-transfer record failed",
      error instanceof Error ? error.name : typeof error,
    );
  }
}
