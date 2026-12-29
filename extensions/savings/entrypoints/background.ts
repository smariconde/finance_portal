import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";

import { workerMessageSchema } from "../capture/messages";
import type { ToriiSettings } from "../capture/torii";
import {
  createSavingsWorker,
  EMPTY_STATE,
  type SavingsState,
} from "../capture/worker";

const RETRY_ALARM = "send-pending";
const RETRY_PERIOD_MINUTES = 15;

/** El service worker: decide cuándo leer, entiende la respuesta y es el único que envía. */
export default defineBackground(() => {
  const worker = createSavingsWorker({
    loadState: async () => ({
      ...EMPTY_STATE,
      ...((await browser.storage.local.get("state")).state as
        SavingsState | undefined),
    }),
    saveState: (state) => browser.storage.local.set({ state }),
    loadSettings: async () =>
      ((await browser.storage.local.get("settings")).settings as
        ToriiSettings | undefined) ?? null,
    fetch: (input, init) => fetch(input, init),
    now: () => new Date(),
  });

  browser.runtime.onMessage.addListener((raw, sender, respond) => {
    const parsed = workerMessageSchema.safeParse(raw);
    if (!parsed.success || sender.id !== browser.runtime.id) return;
    const message = parsed.data;
    const work: Promise<unknown> =
      message.type === "reading_due"
        ? worker.readingDue(message.forced)
        : message.type === "balanz_answered"
          ? worker.balanzAnswered(message)
          : worker.connectionSaved();
    void work.then(
      (value) => respond(value ?? null),
      () => respond(null),
    );
    return true;
  });

  void browser.alarms.create(RETRY_ALARM, {
    periodInMinutes: RETRY_PERIOD_MINUTES,
  });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === RETRY_ALARM) void worker.sendPending();
  });
});
