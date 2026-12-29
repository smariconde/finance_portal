import { defineContentScript } from "wxt/utils/define-content-script";

import { BALANZ_MATCHES } from "../manifest";
import { installMeasure } from "../measure/page-responses";

/** El script del mundo de la página: escucha y reduce, no pide ni manda nada. */
export default defineContentScript({
  matches: BALANZ_MATCHES,
  runAt: "document_start",
  world: "MAIN",
  main() {
    installMeasure(window);
  },
});
