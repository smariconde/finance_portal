import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";

import type {
  ExportedPage,
  ExportPageMessage,
  WorkerMessage,
} from "../capture/messages";
import { listenFetchCapture } from "../capture/fetch-capture";
import { ALL_PORTAL_MATCHES } from "../portals/portal-matches";
import { adapterFor } from "../portals/registry";
import type {
  FetchedResponse,
  PortalAdapter,
  PortalDocument,
} from "../portals/types";

/** Cuánto se espera a que la página termine de pedir su listado. */
const READY_TIMEOUT_MS = 10_000;
const READY_POLL_MS = 250;

/**
 * Captura al ver (ADR 0089, `F13-02`): cuando una ficha o un listado de un
 * portal declarado termina de cargar, lee el documento ya cargado —ningún
 * pedido propio, ningún clic— y le pasa la lectura al service worker. Un
 * desafío se reporta y no se lee nada más.
 */
export default defineContentScript({
  matches: [...ALL_PORTAL_MATCHES],
  runAt: "document_idle",
  async main() {
    const adapter = adapterFor(location.href);
    if (adapter === null) return;

    // Lo que la página pide después de cargar llega por el script del mundo
    // de la página (`fetch-capture`); sin rutas declaradas no hay nada que oír.
    const fetched: FetchedResponse[] = [];
    if ((adapter.fetchCaptures ?? []).length > 0)
      listenFetchCapture(window, (event) => event.source === window, fetched);

    browser.runtime.onMessage.addListener((message: unknown) => {
      if ((message as ExportPageMessage | null)?.type !== "export_page") return;
      const exported: ExportedPage = {
        exportVersion: "listing-page-export-1.0.0",
        source: adapter.sourceId,
        adapterVersion: adapter.version,
        document: snapshotOf(adapter, fetched),
      };
      return Promise.resolve(exported);
    });

    const readyWhen = adapter.readyWhen;
    if (readyWhen !== undefined) {
      const until = Date.now() + READY_TIMEOUT_MS;
      const url = new URL(location.href);
      while (!readyWhen(url, fetched) && Date.now() < until)
        await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
    }
    const snapshot = snapshotOf(adapter, fetched);

    const challenged = adapter.challengeSelectors.some(
      (selector) => document.querySelector(selector) !== null,
    );
    const message: WorkerMessage = challenged
      ? { type: "challenge_seen", source: adapter.sourceId }
      : {
          type: "page_read",
          source: adapter.sourceId,
          adapterVersion: adapter.version,
          reading: adapter.read(snapshot),
          photoUrls: adapter.readPhotos(snapshot),
        };
    void browser.runtime.sendMessage(message).catch(() => undefined);
  },
});

function snapshotOf(
  adapter: PortalAdapter,
  fetched: readonly FetchedResponse[],
): PortalDocument {
  const embeddedStates: Record<string, string | null> = {};
  for (const selector of adapter.embeddedStateSelectors) {
    embeddedStates[selector] =
      document.querySelector(selector)?.textContent ?? null;
  }
  for (const { key, prefix } of adapter.embeddedStateScripts ?? []) {
    const texts = Array.from(
      document.querySelectorAll("script:not([src])"),
      (script) => script.textContent ?? "",
    ).filter((text) => text.startsWith(prefix));
    embeddedStates[key] = texts.length === 0 ? null : JSON.stringify(texts);
  }
  return {
    ...((adapter.fetchCaptures ?? []).length > 0
      ? { fetched: [...fetched] }
      : {}),
    url: location.href,
    capturedAt: new Date().toISOString(),
    embeddedStates,
    jsonLd: Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
      (script) => script.textContent ?? "",
    ),
  };
}
