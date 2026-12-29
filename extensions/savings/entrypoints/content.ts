import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";

import { BALANZ_MATCHES } from "../manifest";
import {
  listenMeasure,
  type MeasuredResponse,
} from "../measure/page-responses";

/** Guarda en memoria lo medido y se lo da al popup cuando el owner lo pide. */
export default defineContentScript({
  matches: BALANZ_MATCHES,
  runAt: "document_start",
  main() {
    const measured: MeasuredResponse[] = [];
    listenMeasure(window, (event) => event.source === window, measured);
    browser.runtime.onMessage.addListener((message, _sender, respond) => {
      if ((message as { type?: unknown }).type === "read_measure")
        respond(measured);
    });
  },
});
