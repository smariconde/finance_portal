import { z } from "zod";

import type { FetchedResponse } from "../portals/types";

/**
 * Lectura al pasar de lo que la página ya pidió (`fetch-capture-1.0.0`,
 * `F13-04`). La Voz arma su listado en el navegador: el documento trae los
 * «súper destacados» de toda la provincia y los resultados de la búsqueda
 * llegan después por `fetch` a `/api/search` (medido el 2026-12-18). Un
 * content script vive en otro mundo y no ve esa respuesta, y pedirla de nuevo
 * sería un pedido propio, que la extensión no hace (ADR 0089, Decisión 2).
 *
 * Así que un script mínimo corre en el mundo de la página desde
 * `document_start`, envuelve `fetch` y, cuando una respuesta de una ruta
 * declarada vuelve bien, lee una copia (`clone()`) y la guarda en memoria. El
 * content script se la pide por `postMessage` y recibe también las que lleguen
 * después. Nada más cruza: ni otras rutas, ni encabezados, ni cookies.
 */
export const FETCH_CAPTURE_VERSION = "fetch-capture-1.0.0";

export const FETCH_CAPTURE_CHANNEL = "torii-fetch-capture";
/** Cuántas respuestas se guardan: la página pide una por carga. */
export const MAX_CAPTURED_RESPONSES = 4;
/** Medido: 241 KB por página de 24 avisos. */
export const MAX_CAPTURED_BODY_CHARS = 4_000_000;

type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type CaptureWindow = {
  fetch: FetchLike;
  readonly location: { readonly origin: string; readonly href: string };
  postMessage: (message: unknown, targetOrigin: string) => void;
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent) => void,
  ) => void;
};

const messageSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    channel: z.literal(FETCH_CAPTURE_CHANNEL),
    kind: z.literal("request"),
  }),
  z.strictObject({
    channel: z.literal(FETCH_CAPTURE_CHANNEL),
    kind: z.literal("responses"),
    responses: z
      .array(
        z.strictObject({
          url: z.string().max(4_096),
          body: z.string().max(MAX_CAPTURED_BODY_CHARS),
        }),
      )
      .max(MAX_CAPTURED_RESPONSES),
  }),
]);

function requestUrl(input: RequestInfo | URL, base: string): URL | null {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  return URL.canParse(raw, base) ? new URL(raw, base) : null;
}

/** Corre en el mundo de la página: envuelve `fetch` una sola vez. */
export function installFetchCapture(
  target: CaptureWindow,
  paths: readonly string[],
): void {
  const captured: FetchedResponse[] = [];
  const origin = target.location.origin;
  const publish = () =>
    target.postMessage(
      {
        channel: FETCH_CAPTURE_CHANNEL,
        kind: "responses",
        responses: [...captured],
      },
      origin,
    );

  const original = target.fetch.bind(target);
  target.fetch = async (input, init) => {
    const response = await original(input, init);
    const url = requestUrl(input, target.location.href);
    if (
      url !== null &&
      url.origin === origin &&
      paths.includes(url.pathname) &&
      response.ok
    ) {
      void response
        .clone()
        .text()
        .then((body) => {
          if (body.length > MAX_CAPTURED_BODY_CHARS) return;
          captured.push({ url: url.href, body });
          if (captured.length > MAX_CAPTURED_RESPONSES) captured.shift();
          publish();
        })
        .catch(() => undefined);
    }
    return response;
  };

  target.addEventListener("message", (event) => {
    const parsed = messageSchema.safeParse(event.data);
    if (parsed.success && parsed.data.kind === "request") publish();
  });
}

/**
 * Corre en el content script: pide lo capturado y deja en `into` la última
 * lista que llegue. Sólo acepta mensajes de la misma ventana y del canal.
 */
export function listenFetchCapture(
  target: Pick<CaptureWindow, "postMessage" | "addEventListener"> & {
    readonly location: { readonly origin: string };
  },
  isSameWindow: (event: MessageEvent) => boolean,
  into: FetchedResponse[],
): void {
  target.addEventListener("message", (event) => {
    if (!isSameWindow(event)) return;
    const parsed = messageSchema.safeParse(event.data);
    if (!parsed.success || parsed.data.kind !== "responses") return;
    into.splice(0, into.length, ...parsed.data.responses);
  });
  target.postMessage(
    { channel: FETCH_CAPTURE_CHANNEL, kind: "request" },
    target.location.origin,
  );
}
