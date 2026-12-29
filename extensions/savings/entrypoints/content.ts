import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";

import type { BalanzRead } from "../capture/balanz-routes";
import {
  pageMessageSchema,
  SAVINGS_CHANNEL,
  type PageRequest,
  type WorkerMessage,
} from "../capture/messages";
import { BALANZ_MATCHES } from "../manifest";

/** Entre una consulta y la siguiente: nunca dos a la vez ni en ráfaga. */
const SPACING_MS = 5_000;

/** El puente: pregunta qué toca leer y pasa la respuesta. No ve la credencial. */
export default defineContentScript({
  matches: BALANZ_MATCHES,
  runAt: "document_start",
  main() {
    const tell = async (message: WorkerMessage): Promise<unknown> => {
      try {
        return await browser.runtime.sendMessage(message);
      } catch {
        // La extensión se recargó: esta pestaña vuelve a hablar al recargarse.
        return null;
      }
    };
    const readIfDue = async (forced: boolean): Promise<boolean> => {
      const read = (await tell({
        type: "reading_due",
        forced,
      })) as BalanzRead | null;
      if (read === null || read === undefined) return false;
      const request: PageRequest = {
        channel: SAVINGS_CHANNEL,
        kind: "read",
        read,
      };
      window.postMessage(request, window.location.origin);
      return true;
    };

    // Una pestaña olvidada no pide: la página vuelve a avisar cuando se la mira.
    const readIfSeen = () => {
      if (document.visibilityState === "visible") void readIfDue(false);
    };

    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const parsed = pageMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.kind === "session_ready") return readIfSeen();
      const { read, account, status, body } = message;
      void tell({ type: "balanz_answered", read, account, status, body }).then(
        () => setTimeout(readIfSeen, SPACING_MS),
      );
    });

    browser.runtime.onMessage.addListener((message, _sender, respond) => {
      if ((message as { type?: unknown }).type !== "read_now") return;
      void readIfDue(true).then(respond);
      return true;
    });
  },
});
