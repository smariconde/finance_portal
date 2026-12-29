import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";

import {
  pageMessageSchema,
  SAVINGS_CHANNEL,
  type PageRequest,
  type ReadingDue,
  type WorkerMessage,
} from "../capture/messages";
import { BALANZ_MATCHES } from "../manifest";

/** El puente: pregunta si toca leer y pasa la respuesta. No ve la credencial. */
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
      const due = (await tell({ type: "reading_due", forced })) as ReadingDue;
      if (due === null || due === undefined) return false;
      const request: PageRequest = {
        channel: SAVINGS_CHANNEL,
        kind: "read_portfolio",
        on: due.on,
      };
      window.postMessage(request, window.location.origin);
      return true;
    };

    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const parsed = pageMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.kind === "session_ready") {
        // Una pestaña olvidada no pide: la página vuelve a avisar cuando se la mira.
        if (document.visibilityState === "visible") void readIfDue(false);
        return;
      }
      const { account, status, body } = message;
      void tell({ type: "portfolio_read", account, status, body });
    });

    browser.runtime.onMessage.addListener((message, _sender, respond) => {
      if ((message as { type?: unknown }).type !== "read_now") return;
      void readIfDue(true).then(respond);
      return true;
    });
  },
});
