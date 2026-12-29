import { balanzPath, sessionAccountOf, type BalanzRead } from "./balanz-routes";
import {
  MAX_BODY_CHARS,
  pageRequestSchema,
  SAVINGS_CHANNEL,
  type PageMessage,
} from "./messages";

/**
 * La sesión del owner, dentro de la página de Balanz (ADR 0094, Decisión 1). Mira los
 * `fetch` que hace la página y, de una consulta de cartera, recuerda en memoria con qué
 * encabezados la hizo. Con eso hace la consulta que la extensión decide, de a una.
 *
 * La credencial vive en este cierre y muere con la pestaña: no se guarda ni se publica.
 * Del ingreso no se mira nada, porque su ruta no está en la lista.
 */
export type SessionWindow = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  readonly location: { readonly origin: string; readonly href: string };
  postMessage: (message: unknown, targetOrigin: string) => void;
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent) => void,
  ) => void;
};

/** La página refresca sola cada pocos segundos o minutos: un aviso por minuto alcanza. */
const READY_EVERY_MS = 60_000;
const READ_TIMEOUT_MS = 30_000;
/** Los encabezados que la página usa en una consulta; ningún otro se copia. */
const COPIED_HEADERS = ["authorization", "accept", "lang"] as const;

type Session = {
  readonly account: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly credentials: RequestCredentials;
};

function sessionOf(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  location: SessionWindow["location"],
): Session | null {
  const request =
    typeof input === "string" || input instanceof URL ? null : input;
  const raw = request === null ? String(input) : request.url;
  if (!URL.canParse(raw, location.href)) return null;
  const url = new URL(raw, location.href);
  if (url.origin !== location.origin) return null;
  const account = sessionAccountOf(
    url,
    init?.method ?? request?.method ?? "GET",
  );
  if (account === null) return null;
  const sent = new Headers(init?.headers ?? request?.headers);
  if (!sent.has("authorization")) return null;
  return {
    account,
    headers: Object.fromEntries(
      COPIED_HEADERS.flatMap((name) => {
        const value = sent.get(name);
        return value === null ? [] : [[name, value]];
      }),
    ),
    credentials: init?.credentials ?? request?.credentials ?? "same-origin",
  };
}

export function installPageSession(
  target: SessionWindow,
  isSameWindow: (event: MessageEvent) => boolean,
  now: () => number = Date.now,
): void {
  const { origin } = target.location;
  const originalFetch = target.fetch.bind(target);
  const publish = (message: PageMessage) => target.postMessage(message, origin);
  let session: Session | null = null;
  let announcedAt = Number.NEGATIVE_INFINITY;
  let reading = false;

  target.fetch = async (input, init) => {
    let seen: Session | null = null;
    try {
      seen = sessionOf(input, init, target.location);
    } catch {
      // Mirar un pedido nunca se lo puede romper a la página.
    }
    const response = await originalFetch(input, init);
    // Sólo una consulta que Balanz aceptó prueba que la sesión sirve.
    if (seen !== null && response.ok) {
      const another = session !== null && session.account !== seen.account;
      session = seen;
      if (another || now() - announcedAt >= READY_EVERY_MS) {
        announcedAt = now();
        publish({ channel: SAVINGS_CHANNEL, kind: "session_ready" });
      }
    }
    return response;
  };

  const ask = async (read: BalanzRead) => {
    if (session === null || reading) return;
    reading = true;
    const { account, headers, credentials } = session;
    const answer = (status: number, body: string) =>
      publish({
        channel: SAVINGS_CHANNEL,
        kind: "answered",
        read: read.kind,
        account,
        status,
        body,
      });
    try {
      const response = await originalFetch(
        new URL(balanzPath(account, read), origin),
        {
          method: "GET",
          headers,
          credentials,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        },
      );
      const body = response.ok ? await response.text() : "";
      answer(response.status, body.length > MAX_BODY_CHARS ? "" : body);
    } catch {
      answer(0, "");
    } finally {
      reading = false;
    }
  };

  target.addEventListener("message", (event) => {
    if (!isSameWindow(event)) return;
    const parsed = pageRequestSchema.safeParse(event.data);
    if (parsed.success) void ask(parsed.data.read);
  });
}
