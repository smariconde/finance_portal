import { z } from "zod";

import { sourceIdSchema } from "@/modules/ingestion/domain/source-registry-entry";

import { classifyIpAddress } from "./ip-address-policy";

/**
 * Autorización de una URL de salida contra la allowlist, como convención
 * versionada.
 *
 * El threat model pide que los adaptadores reciban «IDs o dominios aprobados, no
 * URL arbitraria» (`TM-08`). Acá eso es estructural: no existe una función que
 * tome una URL sola. Toda salida se autoriza contra la entrada de allowlist de
 * **una** fuente, y la entrada empareja host con prefijos de path, porque los
 * dos hosts de la SEC no sirven los mismos recursos.
 *
 * La allowlist concede alcanzabilidad, no permiso. Que un host esté acá no
 * significa que se pueda ingerir de él: eso lo decide el gate de derechos del
 * registro de fuentes, que corre antes y por separado (`TM-15`). Son dos
 * controles a propósito —uno responde «¿a dónde se puede abrir un socket?» y el
 * otro «¿tenemos derecho a estos datos?»— y ninguno cubre al otro.
 */
export const EGRESS_POLICY_VERSION = "egress-policy-1.5.0";

export const egressRejectionCodeSchema = z.enum([
  "source_not_allowlisted",
  "url_unparsable",
  "url_too_long",
  "scheme_not_https",
  "url_contains_credentials",
  "port_not_allowed",
  "host_is_ip_literal",
  "host_not_allowlisted",
  "path_not_allowlisted",
  "user_agent_missing",
  "method_not_allowed",
  "request_body_too_large",
  "request_not_allowed",
  "credential_missing",
  "credential_invalid",
  "credential_in_url",
  "credential_subject_invalid",
  "address_unresolvable",
  "address_not_publicly_routable",
  "redirect_without_location",
  "too_many_redirects",
  "response_too_large",
  "deadline_exceeded",
  "transport_error",
]);

export type EgressRejectionCode = z.infer<typeof egressRejectionCodeSchema>;

/**
 * Error de salida bloqueada. Conserva un código cerrado y auditable y nunca el
 * detalle que lo produjo: el mensaje se arma con origen y path, jamás con la
 * query, que es donde viajaría una key (`TM-02`).
 */
export class EgressBlockedError extends Error {
  readonly code: EgressRejectionCode;
  /** Descripción segura del destino: `https://host/path`, sin query ni fragmento. */
  readonly target: string;

  constructor(code: EgressRejectionCode, target: string, detail?: string) {
    super(
      detail === undefined
        ? `Egress blocked (${code}) for "${target}".`
        : `Egress blocked (${code}) for "${target}": ${detail}.`,
    );
    this.name = "EgressBlockedError";
    this.code = code;
    this.target = target;
  }
}

/** Un host de allowlist: minúsculas, sin puerto, sin punto final, ya en punycode. */
const allowlistHostSchema = z
  .string()
  .trim()
  .min(3)
  .max(253)
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/u,
    "An allowlisted host must be a lowercase, punycode, dotted hostname.",
  );

const pathPrefixSchema = z
  .string()
  .min(1)
  .max(256)
  .startsWith("/")
  .refine((value) => !value.includes(".."), {
    message: "A path prefix must not contain a traversal segment.",
  });

export const egressOriginSchema = z
  .object({
    host: allowlistHostSchema,
    pathPrefixes: z.array(pathPrefixSchema).max(16),
    /** Recursos fijos que no admiten un query string. */
    exactPaths: z.array(pathPrefixSchema).min(1).max(16).optional(),
  })
  .refine(
    (origin) =>
      origin.pathPrefixes.length > 0 || origin.exactPaths !== undefined,
  );

export type EgressOrigin = z.infer<typeof egressOriginSchema>;

export const MAX_EGRESS_URL_LENGTH = 2048;

/**
 * Método que una fuente admite. Uno solo por fuente: un buscador o un modelo se
 * consultan con `POST` y no tienen nada que pedir por `GET`, y una fuente de
 * datos se lee con `GET` y no tiene nada que recibir (ADR 0033). La excepción es
 * una fuente de datos que sólo responde a un formulario, como Estimaciones
 * Agrícolas (ADR 0071): `POST`, sin credencial y con techo de cuerpo.
 */
export const egressMethodSchema = z.enum(["GET", "POST"]);

export type EgressMethod = z.infer<typeof egressMethodSchema>;

/**
 * Con qué se presenta el cliente. La SEC exige un contacto real y lo trae la
 * configuración del owner; una fuente nueva recibe un nombre genérico del
 * proyecto, porque ese contacto no tiene por qué llegarle a un modelo.
 */
export const egressIdentificationSchema = z.enum(["owner_contact", "project"]);

export type EgressIdentification = z.infer<typeof egressIdentificationSchema>;

/**
 * Credencial de una fuente: **qué variable** la trae y **en qué header** va,
 * nunca el valor. La agrega la puerta al salir, así que un adaptador no la ve y
 * no puede mandarla a otro host (`TM-02`, `TM-08`).
 */
const credentialVariableSchema = z.string().regex(/^[A-Z][A-Z0-9_]{2,63}$/u);

const envBearerCredentialSchema = z.object({
  kind: z.literal("env_bearer").default("env_bearer"),
  variable: credentialVariableSchema,
  header: z.literal("authorization"),
  scheme: z.literal("Bearer"),
});

/**
 * Autenticación Basic de una app OAuth: `base64(usuario:clave)` desde dos
 * variables (ADR 0076). Sólo para un endpoint de token: es la app la que se
 * autentica, no el owner.
 */
const envBasicCredentialSchema = z.object({
  kind: z.literal("env_basic"),
  userVariable: credentialVariableSchema,
  passwordVariable: credentialVariableSchema,
  header: z.literal("authorization"),
  scheme: z.literal("Basic"),
});

/**
 * Un bearer que no vive en el entorno: lo entrega un proveedor server-only por
 * su nombre declarado —el access token de Schwab, que se descifra de la base de
 * trading y se renueva cada 30 minutos (ADR 0076)—. El adaptador tampoco lo ve.
 */
export const egressCredentialProviderSchema = z.enum([
  "schwab-access-token",
  "iol-access-token",
  "iol-mcp-access-token",
]);

export type EgressCredentialProvider = z.infer<
  typeof egressCredentialProviderSchema
>;

const providedBearerCredentialSchema = z.object({
  kind: z.literal("provided_bearer"),
  provider: egressCredentialProviderSchema,
  /**
   * La fuente tiene un token por sujeto —un titular de IOL (ADR 0093)—: el
   * pedido dice de quién es y la puerta trae ese y ningún otro. Sin sujeto no
   * sale nada; no hay uno por defecto.
   */
  subject: z.literal("required").optional(),
  header: z.literal("authorization"),
  scheme: z.literal("Bearer"),
});

/**
 * Una clave que la fuente sólo acepta como parámetro de la URL (Alpha Vantage,
 * ADR 0083). La puerta la agrega a la URL ya autorizada, nunca el adaptador; una
 * URL que ya trae el parámetro se rechaza, y en un log sólo aparecen origen y
 * path. La fuente no puede seguir redirects.
 */
const envQueryCredentialSchema = z.object({
  kind: z.literal("env_query"),
  variable: credentialVariableSchema,
  parameter: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/u),
});

/**
 * Una clave que la fuente sólo acepta como segmento de la ruta: el bot de
 * Telegram (`/bot<token>/sendMessage`, ADR 0092). El adaptador pide la ruta sin
 * el segmento (`/sendMessage`), la puerta la autoriza así y recién después
 * antepone `/<prefijo><clave>`; en un log y en un error sólo aparece la ruta
 * autorizada. La fuente no puede seguir redirects.
 */
const envPathCredentialSchema = z.object({
  kind: z.literal("env_path"),
  variable: credentialVariableSchema,
  segmentPrefix: z.string().regex(/^[a-z]{1,16}$/u),
});

export const egressCredentialSchema = z.union([
  envBearerCredentialSchema,
  envBasicCredentialSchema,
  providedBearerCredentialSchema,
  envQueryCredentialSchema,
  envPathCredentialSchema,
]);

export type EgressCredential = z.infer<typeof egressCredentialSchema>;

/**
 * Una fuente que es un servidor MCP (ADR 0093): lectura y escritura comparten
 * método y ruta, y lo que las distingue es la herramienta que nombra el cuerpo.
 * Por eso la puerta lee el cuerpo y deja pasar sólo un `tools/call` de esta lista.
 */
const egressMcpSchema = z.object({
  tools: z
    .array(z.string().regex(/^[a-z][a-z_]{2,63}$/u))
    .min(1)
    .max(16),
  protocolVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
});

export type EgressMcp = z.infer<typeof egressMcpSchema>;

const hasExactly = (value: unknown, keys: readonly string[]): boolean =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join() === [...keys].sort().join();

/**
 * Un pedido suelto, con exactamente las claves que se esperan. El texto tiene que
 * ser el mismo que da volver a escribirlo: una clave repetida se leería distinto
 * acá que en el servidor.
 */
export function isAllowedMcpCall(body: Uint8Array, mcp: EgressMcp): boolean {
  const text = new TextDecoder().decode(body);
  let call: unknown;
  try {
    call = JSON.parse(text);
  } catch {
    return false;
  }
  if (!hasExactly(call, ["jsonrpc", "id", "method", "params"])) return false;
  const { method, params } = call as { method: unknown; params: unknown };
  if (method !== "tools/call" || !hasExactly(params, ["name", "arguments"])) {
    return false;
  }
  const { name } = params as { name: unknown };
  return (
    typeof name === "string" &&
    mcp.tools.includes(name) &&
    JSON.stringify(call) === text
  );
}

export const egressAllowlistEntrySchema = z
  .object({
    sourceId: sourceIdSchema,
    origins: z.array(egressOriginSchema).min(1).max(8),
    method: egressMethodSchema.default("GET"),
    identification: egressIdentificationSchema.default("owner_contact"),
    credential: egressCredentialSchema.nullable().default(null),
    mcp: egressMcpSchema.optional(),
    /** Origen real de la aplicación para una clave CDN restringida por dominio. */
    refererOriginVariable: credentialVariableSchema.optional(),
    /**
     * Techo del cuerpo **del pedido**. Cero para `GET`: no manda nada. En un
     * `POST` acota lo que se le puede mandar a la fuente, que es justamente lo
     * que cuesta en un modelo.
     */
    maxRequestBytes: z
      .number()
      .int()
      .min(0)
      .max(1024 * 1024)
      .default(0),
    /** Techo de bytes leídos del cuerpo; se corta el stream, no se lee y descarta. */
    maxResponseBytes: z
      .number()
      .int()
      .min(1024)
      .max(64 * 1024 * 1024),
    /** Presupuesto de tiempo de la operación completa, redirects incluidos. */
    deadlineMs: z.number().int().min(1000).max(120_000),
    maxRedirects: z.number().int().min(0).max(5),
  })
  .superRefine((entry, context) => {
    if (entry.mcp !== undefined && entry.method !== "POST") {
      context.addIssue({
        code: "custom",
        path: ["mcp"],
        message: "An MCP source is called with POST.",
      });
    }

    if (entry.method === "GET" && entry.maxRequestBytes !== 0) {
      context.addIssue({
        code: "custom",
        path: ["maxRequestBytes"],
        message: "A GET source sends no body.",
      });
    }

    if (entry.method === "POST" && entry.maxRequestBytes < 1024) {
      context.addIssue({
        code: "custom",
        path: ["maxRequestBytes"],
        message: "A POST source declares a request body ceiling.",
      });
    }

    // Un redirect de un `POST` obliga a decidir si el cuerpo —y la
    // credencial— se reenvían a otro destino. La respuesta es que no hay
    // redirect que seguir.
    if (entry.method === "POST" && entry.maxRedirects !== 0) {
      context.addIssue({
        code: "custom",
        path: ["maxRedirects"],
        message: "A POST source never follows redirects.",
      });
    }

    // Una clave en la URL viajaría con el pedido al destino de un redirect si
    // éste la repitiera; no hay redirect que seguir (ADR 0083).
    if (entry.credential?.kind === "env_query" && entry.maxRedirects !== 0) {
      context.addIssue({
        code: "custom",
        path: ["maxRedirects"],
        message: "A source with a query credential never follows redirects.",
      });
    }

    // Igual con la clave en la ruta (ADR 0092): un redirect relativo la
    // arrastraría a otra ruta del mismo host.
    if (entry.credential?.kind === "env_path" && entry.maxRedirects !== 0) {
      context.addIssue({
        code: "custom",
        path: ["maxRedirects"],
        message: "A source with a path credential never follows redirects.",
      });
    }
  });

export type EgressAllowlistEntry = z.infer<typeof egressAllowlistEntrySchema>;

export type EgressAuthorization =
  | {
      readonly allowed: true;
      /** URL normalizada que se va a pedir, ya validada. */
      readonly url: URL;
      /** Origen y path, sin query: lo único que puede aparecer en un log. */
      readonly target: string;
    }
  | { readonly allowed: false; readonly code: EgressRejectionCode };

/**
 * Nombre de host comparable: minúsculas y sin el punto raíz final. `WWW.SEC.GOV.`
 * y `www.sec.gov` son el mismo host y ninguna de las dos formas debe poder
 * esquivar la comparación.
 *
 * No se hace ninguna otra normalización. `URL` ya entrega el host en punycode,
 * así que un nombre con caracteres unicode llega acá como `xn--…` y simplemente
 * no coincide con ninguna entrada.
 */
function normalizeHost(hostname: string): string {
  const lowercase = hostname.toLowerCase();

  return lowercase.endsWith(".") ? lowercase.slice(0, -1) : lowercase;
}

export function describeEgressTarget(url: URL): string {
  return `${url.origin}${url.pathname}`;
}

/**
 * Autoriza una URL contra una entrada de allowlist. Devuelve un resultado en vez
 * de lanzar porque el llamador la usa dos veces: para la URL pedida y para cada
 * redirect, y el segundo caso necesita distinguir el código.
 */
export function authorizeEgressUrl(
  rawUrl: string,
  entry: EgressAllowlistEntry,
): EgressAuthorization {
  if (rawUrl.length > MAX_EGRESS_URL_LENGTH) {
    return { allowed: false, code: "url_too_long" };
  }

  let url: URL;

  try {
    url = new URL(rawUrl);
  } catch {
    return { allowed: false, code: "url_unparsable" };
  }

  if (url.protocol !== "https:") {
    return { allowed: false, code: "scheme_not_https" };
  }

  // `https://www.sec.gov@attacker.example/` parsea con host `attacker.example`.
  // No hay fuente aprobada que use credenciales en la URL, así que su presencia
  // sólo puede ser un intento de confundir a un lector humano.
  if (url.username !== "" || url.password !== "") {
    return { allowed: false, code: "url_contains_credentials" };
  }

  // `URL` deja `port` vacío cuando es el default del esquema. Cualquier puerto
  // explícito distinto de 443 apunta a otro servicio del mismo nombre.
  if (url.port !== "" && url.port !== "443") {
    return { allowed: false, code: "port_not_allowed" };
  }

  const host = normalizeHost(url.hostname);

  // Un literal IP como host saltea el punto donde se validan las direcciones:
  // no hay resolución que interceptar. Las fuentes aprobadas se nombran, no se
  // numeran.
  if (
    url.hostname.startsWith("[") ||
    classifyIpAddress(host).category !== "unparsable"
  ) {
    return { allowed: false, code: "host_is_ip_literal" };
  }

  const origin = entry.origins.find((candidate) => candidate.host === host);

  if (origin === undefined) {
    return { allowed: false, code: "host_not_allowlisted" };
  }

  // `url.pathname` ya viene resuelto y normalizado por `URL`: `/a/../../etc` se
  // colapsa antes de compararse, así que el prefijo no se puede esquivar con
  // segmentos relativos. Se compara sobre esa forma, nunca sobre el texto crudo.
  const path = url.pathname;

  const matchesExactPath =
    url.search === "" && url.hash === "" && origin.exactPaths?.includes(path);
  if (
    !matchesExactPath &&
    !origin.pathPrefixes.some((prefix) => path.startsWith(prefix))
  ) {
    return { allowed: false, code: "path_not_allowlisted" };
  }

  return { allowed: true, url, target: describeEgressTarget(url) };
}
