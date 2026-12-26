import { findEgressAllowlistEntry } from "./egress-allowlist";
import {
  authorizeEgressUrl,
  describeEgressTarget,
  EgressBlockedError,
  isAllowedMcpCall,
  MAX_EGRESS_URL_LENGTH,
  type EgressAllowlistEntry,
  type EgressCredential,
  type EgressCredentialProvider,
} from "./egress-policy";
import type { EgressTransport } from "./https-transport";

/**
 * Única puerta de salida del proyecto.
 *
 * No existe una variante que acepte una URL sin fuente: el `sourceId` es el que
 * trae la allowlist, y sin entrada de allowlist no hay pedido. Un adaptador de
 * proveedor construye el path de su recurso y nada más; no elige a dónde va el
 * socket (`TM-08`).
 */
export const APPROVED_RESOURCE_CLIENT_VERSION = "egress-client-1.5.0";

/**
 * Nombre con el que se presenta el proyecto ante una fuente que no exige
 * contacto (ADR 0033). Es genérico a propósito: el contacto del owner es un
 * requisito de la SEC, no algo que tenga que llegarle a un modelo.
 */
export const EGRESS_PROJECT_USER_AGENT = "portal-financiero/1.0";

/**
 * Forma de una credencial aceptable: texto imprimible ASCII sin espacios. El
 * valor termina en un header, así que un CR o LF partiría el request. El techo
 * cubre un JWT con claims (el token del INDEC, ADR 0069), no sólo una clave.
 */
const CREDENTIAL_PATTERN = /^[\x21-\x7e]{8,4096}$/u;

/** Same preflight used by a job planner and by the door before a socket opens. */
export function credentialProblem(
  value: string | undefined,
): "credential_missing" | "credential_invalid" | null {
  const credential = value?.trim() ?? "";
  if (credential.length === 0) return "credential_missing";
  return CREDENTIAL_PATTERN.test(credential) ? null : "credential_invalid";
}

/** Códigos de redirect que se siguen. Un `GET` sigue siendo `GET` en los cinco. */
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([
  301, 302, 303, 307, 308,
]);

export type ApprovedResourceRequest = {
  readonly sourceId: string;
  readonly url: string;
  /**
   * Contacto del owner, para las fuentes que lo exigen (`owner_contact`). Sin
   * default: la Fair Access de la SEC exige un contacto real, y un default del
   * repositorio haría que todas las instancias se presentaran igual. Se lee de
   * la configuración del owner, no de una constante. Una fuente `project` lo
   * ignora.
   */
  readonly userAgent?: string | null;
  readonly accept?: string;
  /** Debe coincidir con el de la fuente; sin él es `GET`. */
  readonly method?: "GET" | "POST";
  /** Sólo en un `POST`, acotado por `maxRequestBytes` de la fuente. */
  readonly body?: Uint8Array;
  readonly contentType?: string;
  /**
   * De quién es la credencial, cuando la fuente tiene una por sujeto (ADR 0093).
   * Es un identificador, nunca la credencial.
   */
  readonly credentialSubject?: string;
};

export type ApprovedResourceResponse = {
  readonly status: number;
  readonly contentType: string | null;
  readonly retryAfter: string | null;
  readonly body: Uint8Array;
  readonly byteLength: number;
  /** Destinos recorridos, sin query: el primero es el pedido y el último el que respondió. */
  readonly chain: readonly string[];
  readonly fetchedAt: string;
};

export type FetchApprovedResourceDependencies = {
  transport: EgressTransport;
  /** Reloj de pared para la provenance; no se usa para medir el presupuesto. */
  now: () => string;
  /** Reloj monótono en milisegundos: mide el presupuesto sin saltos de hora. */
  elapsedMs: () => number;
  findEntry?: (sourceId: string) => EgressAllowlistEntry | null;
  /**
   * Lee la credencial de una fuente por el nombre que declara su entrada. Es la
   * única forma en que un valor secreto entra a un pedido, y entra acá, después
   * de autorizar el destino.
   */
  readCredential?: (variable: string) => string | undefined;
  /**
   * Entrega el bearer de un proveedor declarado (ADR 0076). Como
   * `readCredential`, se llama recién después de autorizar el destino.
   */
  provideCredential?: (
    provider: EgressCredentialProvider,
    subject: string | null,
  ) => Promise<string | undefined>;
};

function checkedCredential(
  value: string | undefined,
  sourceId: string,
  name: string,
): string {
  const credential = value?.trim() ?? "";
  const problem = credentialProblem(credential);

  // El error nombra la variable o el proveedor, jamás el valor (`TM-02`).
  if (problem !== null) throw new EgressBlockedError(problem, sourceId, name);

  return credential;
}

type HeaderCredential = Exclude<
  EgressCredential,
  { kind: "env_query" } | { kind: "env_path" }
>;

/**
 * Forma de una clave que va en la ruta (ADR 0092): sin `/`, `%`, `.`, `?` ni
 * `#`, así no puede cambiar a qué recurso apunta el pedido.
 */
const PATH_CREDENTIAL_PATTERN = /^[A-Za-z0-9:_-]{8,256}$/u;

async function credentialHeaderOf(
  sourceId: string,
  credential: HeaderCredential,
  readCredential: (variable: string) => string | undefined,
  provideCredential: (
    provider: EgressCredentialProvider,
    subject: string | null,
  ) => Promise<string | undefined>,
  subject: string | null,
): Promise<string> {
  switch (credential.kind) {
    case "env_bearer":
      return `Bearer ${checkedCredential(readCredential(credential.variable), sourceId, credential.variable)}`;
    case "env_basic": {
      const user = checkedCredential(
        readCredential(credential.userVariable),
        sourceId,
        credential.userVariable,
      );
      const password = checkedCredential(
        readCredential(credential.passwordVariable),
        sourceId,
        credential.passwordVariable,
      );
      // RFC 7617: un `:` en el usuario partiría el par.
      if (user.includes(":")) {
        throw new EgressBlockedError(
          "credential_invalid",
          sourceId,
          credential.userVariable,
        );
      }
      return `Basic ${Buffer.from(`${user}:${password}`, "utf8").toString("base64")}`;
    }
    case "provided_bearer":
      return `Bearer ${checkedCredential(await provideCredential(credential.provider, subject), sourceId, credential.provider)}`;
  }
}

/** El ID de un titular: un UUID, que no puede ser otra cosa en un log. */
const CREDENTIAL_SUBJECT_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/**
 * Un sujeto que falta, sobra o está mal escrito corta el pedido: la puerta no
 * elige por su cuenta de quién es la cuenta que se lee (ADR 0093).
 */
function credentialSubjectOf(
  request: ApprovedResourceRequest,
  entry: EgressAllowlistEntry,
): string | null {
  const required =
    entry.credential?.kind === "provided_bearer" &&
    entry.credential.subject === "required";
  const subject = request.credentialSubject;
  if (!required && subject === undefined) return null;
  if (
    !required ||
    subject === undefined ||
    !CREDENTIAL_SUBJECT_PATTERN.test(subject)
  ) {
    throw new EgressBlockedError("credential_subject_invalid", entry.sourceId);
  }
  return subject;
}

function authorizeOrThrow(
  rawUrl: string,
  entry: EgressAllowlistEntry,
): { url: URL; target: string } {
  const authorization = authorizeEgressUrl(rawUrl, entry);

  if (!authorization.allowed) {
    // El destino rechazado no se repite en el error: puede ser justamente la URL
    // que el atacante quería ver en un log (`TM-02`). Se nombra la fuente.
    throw new EgressBlockedError(authorization.code, entry.sourceId);
  }

  return { url: authorization.url, target: authorization.target };
}

export async function fetchApprovedResource(
  request: ApprovedResourceRequest,
  dependencies: FetchApprovedResourceDependencies,
): Promise<ApprovedResourceResponse> {
  const {
    transport,
    now,
    elapsedMs,
    findEntry = findEgressAllowlistEntry,
    readCredential = () => undefined,
    provideCredential = async () => undefined,
  } = dependencies;

  const entry = findEntry(request.sourceId);

  if (entry === null) {
    throw new EgressBlockedError("source_not_allowlisted", request.sourceId);
  }

  const method = request.method ?? "GET";

  if (method !== entry.method) {
    throw new EgressBlockedError("method_not_allowed", entry.sourceId, method);
  }

  const body = request.body;

  if (method === "GET" && body !== undefined) {
    throw new EgressBlockedError(
      "method_not_allowed",
      entry.sourceId,
      "GET with a body",
    );
  }

  if (
    method === "POST" &&
    (body === undefined || body.byteLength > entry.maxRequestBytes)
  ) {
    throw new EgressBlockedError(
      "request_body_too_large",
      entry.sourceId,
      `limit ${entry.maxRequestBytes} bytes`,
    );
  }

  if (
    entry.mcp !== undefined &&
    (body === undefined || !isAllowedMcpCall(body, entry.mcp))
  ) {
    throw new EgressBlockedError("request_not_allowed", entry.sourceId);
  }

  const userAgent =
    entry.identification === "project"
      ? EGRESS_PROJECT_USER_AGENT
      : (request.userAgent ?? "").trim();

  if (userAgent.length === 0) {
    throw new EgressBlockedError("user_agent_missing", entry.sourceId);
  }

  const headers: Record<string, string> = {
    "user-agent": userAgent,
    accept: request.accept ?? "application/json",
    // Sin `accept-encoding`: el techo de bytes se aplica sobre lo que se recibe,
    // y un cuerpo comprimido escondería su tamaño real detrás de la
    // descompresión.
    "accept-encoding": "identity",
    connection: "close",
  };

  if (body !== undefined) {
    headers["content-type"] = request.contentType ?? "application/json";
  }

  if (entry.mcp !== undefined) {
    headers["mcp-protocol-version"] = entry.mcp.protocolVersion;
  }

  const credentialSubject = credentialSubjectOf(request, entry);
  const startedAt = elapsedMs();
  const chain: string[] = [];
  /** Una clave en la ruta, para borrarla de un error del transporte. */
  let secret: string | null = null;
  let current = authorizeOrThrow(request.url, entry);

  if (entry.refererOriginVariable !== undefined) {
    const value = readCredential(entry.refererOriginVariable)?.trim();
    if (value) {
      let origin: URL;
      try {
        origin = new URL(value);
      } catch {
        throw new EgressBlockedError(
          "credential_invalid",
          entry.refererOriginVariable,
        );
      }
      if (
        !["http:", "https:"].includes(origin.protocol) ||
        origin.username ||
        origin.password ||
        origin.pathname !== "/" ||
        origin.search ||
        origin.hash
      ) {
        throw new EgressBlockedError(
          "credential_invalid",
          entry.refererOriginVariable,
        );
      }
      headers.referer = `${origin.origin}/`;
    }
  }

  // La credencial entra después de autorizar el destino, nunca antes: un pedido
  // a un host fuera de la lista no llega a leerla. El error nombra la variable,
  // jamás el valor (`TM-02`).
  if (entry.credential?.kind === "env_query") {
    // La clave va en la URL ya autorizada (ADR 0083). Si el adaptador puso el
    // parámetro, la URL se rechaza: el valor tiene que venir de la puerta.
    const parameter = entry.credential.parameter;
    if (current.url.searchParams.has(parameter)) {
      throw new EgressBlockedError(
        "credential_in_url",
        entry.sourceId,
        parameter,
      );
    }
    const url = new URL(current.url);
    url.searchParams.append(
      parameter,
      checkedCredential(
        readCredential(entry.credential.variable),
        entry.sourceId,
        entry.credential.variable,
      ),
    );
    if (url.toString().length > MAX_EGRESS_URL_LENGTH) {
      throw new EgressBlockedError("url_too_long", current.target);
    }
    current = { url, target: current.target };
  } else if (entry.credential?.kind === "env_path") {
    // La clave va como primer segmento de la ruta ya autorizada (ADR 0092).
    const credential = checkedCredential(
      readCredential(entry.credential.variable),
      entry.sourceId,
      entry.credential.variable,
    );
    if (!PATH_CREDENTIAL_PATTERN.test(credential)) {
      throw new EgressBlockedError(
        "credential_invalid",
        entry.sourceId,
        entry.credential.variable,
      );
    }
    secret = credential;
    const url = new URL(current.url);
    url.pathname = `/${entry.credential.segmentPrefix}${credential}${url.pathname}`;
    if (url.toString().length > MAX_EGRESS_URL_LENGTH) {
      throw new EgressBlockedError("url_too_long", current.target);
    }
    current = { url, target: current.target };
  } else if (entry.credential !== null) {
    headers[entry.credential.header] = await credentialHeaderOf(
      entry.sourceId,
      entry.credential,
      readCredential,
      provideCredential,
      credentialSubject,
    );
  }

  for (let hop = 0; hop <= entry.maxRedirects; hop += 1) {
    chain.push(current.target);

    const remainingMs = entry.deadlineMs - (elapsedMs() - startedAt);

    if (remainingMs <= 0) {
      throw new EgressBlockedError("deadline_exceeded", current.target);
    }

    const response = await transport({
      url: current.url,
      method,
      body,
      headers,
      maxResponseBytes: entry.maxResponseBytes,
      timeoutMs: remainingMs,
    }).catch((error: unknown) => {
      // Un error del transporte podría citar la URL, que con una clave en la
      // ruta la lleva (ADR 0092): se reemplaza antes de que suba.
      if (secret !== null && error instanceof Error) {
        const redacted = secret;
        error.message = error.message.split(redacted).join("[redacted]");
        if (error.stack)
          error.stack = error.stack.split(redacted).join("[redacted]");
      }
      throw error;
    });

    if (!REDIRECT_STATUSES.has(response.status)) {
      return {
        status: response.status,
        contentType: response.contentType,
        retryAfter: response.retryAfter,
        body: response.body,
        byteLength: response.body.byteLength,
        chain,
        fetchedAt: now(),
      };
    }

    if (response.location === null || response.location.trim().length === 0) {
      throw new EgressBlockedError("redirect_without_location", current.target);
    }

    let next: URL;

    try {
      // Un `Location` relativo se resuelve contra el salto actual, que ya está
      // autorizado. La resolución no autoriza nada por sí sola: el destino
      // resultante vuelve a pasar por la allowlist en la próxima vuelta, así que
      // un redirect fuera del host aprobado corta la cadena.
      next = new URL(response.location, current.url);
    } catch {
      throw new EgressBlockedError("url_unparsable", current.target);
    }

    const nextUrl = next.toString();

    if (nextUrl.length > MAX_EGRESS_URL_LENGTH) {
      throw new EgressBlockedError("url_too_long", current.target);
    }

    current = authorizeOrThrow(nextUrl, entry);
  }

  throw new EgressBlockedError(
    "too_many_redirects",
    describeEgressTarget(current.url),
  );
}
