import { z } from "zod";

import {
  accountTokensOf,
  maskedPath,
  readModeOf,
  shapeOf,
  withoutPersonal,
} from "./reduce";

/**
 * Escucha lo que la página de Balanz ya pidió (`F17-01`). Corre en el mundo de
 * la página desde `document_start` y mira `fetch` y `XMLHttpRequest`: la web
 * es Angular, que suele usar el segundo. Reduce la respuesta **antes** de que
 * salga de ahí; nunca hace un pedido propio ni mira lo que la página manda:
 * ni cuerpos, ni encabezados, ni contraseña.
 */
export const MEASURE_CHANNEL = "torii-balanz-measure";
export const MAX_MEASURED = 80;
export const MAX_BODY_CHARS = 4_000_000;

const measuredSchema = z.strictObject({
  at: z.string().max(40),
  via: z.enum(["fetch", "xhr"]),
  path: z.string().max(4_096),
  status: z.number(),
  kind: z.enum(["values", "shape", "unread"]),
  /** Por qué no se leyó: un archivo, un tamaño o algo que no es JSON. */
  note: z.string().max(200).nullable(),
  chars: z.number().nullable(),
  data: z.unknown(),
});

export type MeasuredResponse = z.infer<typeof measuredSchema>;

const messageSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    channel: z.literal(MEASURE_CHANNEL),
    kind: z.literal("request"),
  }),
  z.strictObject({
    channel: z.literal(MEASURE_CHANNEL),
    kind: z.literal("responses"),
    responses: z.array(measuredSchema).max(MAX_MEASURED),
  }),
]);

type XhrLike = Pick<
  XMLHttpRequest,
  | "addEventListener"
  | "getResponseHeader"
  | "response"
  | "responseText"
  | "responseType"
  | "status"
>;

export type MeasuredWindow = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  readonly XMLHttpRequest: { readonly prototype: object };
  readonly location: { readonly origin: string; readonly href: string };
  postMessage: (message: unknown, targetOrigin: string) => void;
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent) => void,
  ) => void;
};

type Seen = {
  readonly via: "fetch" | "xhr";
  readonly url: URL;
  readonly status: number;
  readonly contentType: string | null;
  /** `null` cuando la respuesta no es texto. */
  readonly body: string | null;
};

export function measure(seen: Seen, at: Date): MeasuredResponse | null {
  const mode = readModeOf(seen.url);
  if (mode === "ignored") return null;
  const base = {
    at: at.toISOString(),
    via: seen.via,
    path: maskedPath(seen.url).slice(0, 4_096),
    status: seen.status,
    chars: seen.body?.length ?? null,
  };
  const unread = (note: string): MeasuredResponse => ({
    ...base,
    kind: "unread",
    note: note.slice(0, 200),
    data: null,
  });
  if (seen.body === null)
    return unread(`no es texto: ${seen.contentType ?? "sin tipo"}`);
  if (seen.body.length > MAX_BODY_CHARS) return unread("demasiado grande");
  let parsed: unknown;
  try {
    parsed = JSON.parse(seen.body);
  } catch {
    return unread(`no es JSON: ${seen.contentType ?? "sin tipo"}`);
  }
  return {
    ...base,
    kind: mode,
    note: null,
    data:
      mode === "values"
        ? withoutPersonal(parsed, accountTokensOf(seen.url))
        : shapeOf(parsed),
  };
}

function urlOf(input: unknown, base: string): URL | null {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : ((input as { url?: unknown } | null)?.url ?? "");
  return typeof raw === "string" && URL.canParse(raw, base)
    ? new URL(raw, base)
    : null;
}

const isText = (contentType: string | null) =>
  contentType === null || /json|text/iu.test(contentType);

/** Corre en el mundo de la página. Nada de acá puede romperle un pedido. */
export function installMeasure(
  target: MeasuredWindow,
  now: () => Date = () => new Date(),
): void {
  const measured: MeasuredResponse[] = [];
  const origin = target.location.origin;
  const publish = () =>
    target.postMessage(
      {
        channel: MEASURE_CHANNEL,
        kind: "responses",
        responses: [...measured],
      },
      origin,
    );
  const keep = (seen: Seen) => {
    const entry = measure(seen, now());
    if (entry === null) return;
    // La misma consulta repetida deja la última: la página refresca sola.
    const previous = measured.findIndex(
      (other) => other.path === entry.path && other.via === entry.via,
    );
    if (previous !== -1) measured.splice(previous, 1);
    measured.push(entry);
    if (measured.length > MAX_MEASURED) measured.shift();
    publish();
  };

  const originalFetch = target.fetch.bind(target);
  target.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    try {
      const url = urlOf(input, target.location.href);
      if (url !== null && readModeOf(url) !== "ignored") {
        const contentType = response.headers.get("content-type");
        const seen = {
          via: "fetch" as const,
          url,
          status: response.status,
          contentType,
        };
        if (isText(contentType))
          void response
            .clone()
            .text()
            .then((body) => keep({ ...seen, body }))
            .catch(() => undefined);
        else keep({ ...seen, body: null });
      }
    } catch {
      // La medición nunca le cambia la respuesta a la página.
    }
    return response;
  };

  const prototype = target.XMLHttpRequest.prototype as {
    open: (this: XhrLike, method: string, url: string | URL) => void;
  };
  const originalOpen = prototype.open;
  const urls = new WeakMap<object, URL | null>();
  prototype.open = function (this: XhrLike, ...args) {
    const known = urls.has(this);
    urls.set(this, urlOf(args[1], target.location.href));
    // Un XHR reutilizado ya tiene su oyente.
    if (!known)
      this.addEventListener("load", () => {
        try {
          const url = urls.get(this) ?? null;
          if (url === null || readModeOf(url) === "ignored") return;
          const type = this.responseType;
          keep({
            via: "xhr",
            url,
            status: this.status,
            contentType: this.getResponseHeader("content-type"),
            body:
              type === "" || type === "text"
                ? this.responseText
                : type === "json"
                  ? JSON.stringify(this.response)
                  : null,
          });
        } catch {
          // Igual que arriba.
        }
      });
    return originalOpen.apply(this, args);
  };

  target.addEventListener("message", (event) => {
    const parsed = messageSchema.safeParse(event.data);
    if (parsed.success && parsed.data.kind === "request") publish();
  });
}

/** Corre en el content script: deja en `into` la última lista que llegue. */
export function listenMeasure(
  target: Pick<MeasuredWindow, "postMessage" | "addEventListener"> & {
    readonly location: { readonly origin: string };
  },
  isSameWindow: (event: MessageEvent) => boolean,
  into: MeasuredResponse[],
): void {
  target.addEventListener("message", (event) => {
    if (!isSameWindow(event)) return;
    const parsed = messageSchema.safeParse(event.data);
    if (!parsed.success || parsed.data.kind !== "responses") return;
    into.splice(0, into.length, ...parsed.data.responses);
  });
  target.postMessage(
    { channel: MEASURE_CHANNEL, kind: "request" },
    target.location.origin,
  );
}
