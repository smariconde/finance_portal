import { defineContentScript } from "wxt/utils/define-content-script";

import { installPageSession } from "../capture/page-session";
import { BALANZ_MATCHES } from "../manifest";

/** El script del mundo de la página: el único que ve la sesión. */
export default defineContentScript({
  matches: BALANZ_MATCHES,
  runAt: "document_start",
  world: "MAIN",
  main() {
    installPageSession(window, (event) => event.source === window);
  },
});
