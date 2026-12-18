import { defineContentScript } from "wxt/utils/define-content-script";

import { installFetchCapture } from "../capture/fetch-capture";
import { PORTAL_FETCH_CAPTURES } from "../portals/portal-matches";

/**
 * El script del mundo de la página (`fetch-capture-1.0.0`, `F13-04`): corre
 * antes que el portal, envuelve su `fetch` y guarda una copia de las
 * respuestas de las rutas declaradas, que el content script le pide. No pide
 * nada por su cuenta y no habla con la extensión: sólo con su propia ventana.
 */
export default defineContentScript({
  matches: Object.values(PORTAL_FETCH_CAPTURES).flatMap((capture) => [
    ...capture.matches,
  ]),
  runAt: "document_start",
  world: "MAIN",
  main() {
    const capture = Object.values(PORTAL_FETCH_CAPTURES).find((candidate) =>
      candidate.matches.some((pattern) =>
        location.href.startsWith(pattern.replace(/\*$/u, "")),
      ),
    );
    if (capture === undefined) return;
    installFetchCapture(window, capture.paths);
  },
});
