import { randomUUID } from "node:crypto";

import { SecretEnvelopeError } from "@/modules/account-security/domain/secret-envelope";
import {
  createOAuthState,
  hashOAuthState,
  OAUTH_STATE_TTL_MS,
} from "@/modules/account-security/domain/oauth-state";
import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import {
  iolAccountKey,
  iolClientKey,
} from "@/modules/wealth/domain/iol-account-key";
import {
  iolAccessNeedsRefresh,
  iolRejectionCode,
  isIolCredentialRejection,
  parseIolTokenResponse,
  passwordGrantBody,
  refreshGrantBody,
  type IolCredentials,
  type IolTokenGrant,
} from "@/modules/wealth/domain/iol-auth";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import {
  mcpCallBody,
  parseMcpAccessMode,
  parseMcpHistory,
  type IolMcpTool,
} from "@/modules/wealth/domain/iol-mcp";
import {
  buildIolAuthorizeUrl,
  createPkce,
  mcpCodeForm,
  mcpRefreshForm,
  mcpRejectionCode,
  parseIolAuthorizationCode,
  parseMcpTokenResponse,
  parseRegistration,
  registrationBody,
} from "@/modules/wealth/domain/iol-mcp-auth";
import {
  IOL_TOKEN_ENVELOPE_VERSION,
  openIolToken,
  sealIolToken,
  type IolSecretOwner,
} from "@/modules/wealth/domain/iol-token-envelope";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";

import type {
  StoredIolConnection,
  StoredIolTokens,
  WealthConnectionEventKind,
  WealthHolderStore,
} from "./wealth-holder-store";

/**
 * Conexión de cada titular con IOL (ADR 0093), sin red ni base propias: por el
 * MCP para leer la cuenta, por la API para la renta fija. Lo que
 * sale de acá son códigos cerrados: nunca un token, un usuario ni una
 * contraseña.
 */
export const IOL_CONNECTION_SERVICE_VERSION = "iol-connection-2.0.0";

type HttpReply = { readonly status: number; readonly body: Uint8Array };

export type IolConnectionDependencies = {
  readonly store: WealthHolderStore;
  /** Subclave `iol-token-encryption`. */
  readonly tokenKey: Buffer;
  /** Subclave `wealth-account-hmac`. */
  readonly accountHmacKey: Buffer;
  /** `POST` al endpoint de token de esa puerta. */
  readonly requestToken: (
    door: IolDoor,
    body: Uint8Array,
  ) => Promise<HttpReply>;
  /** Registra el cliente OAuth en el MCP. */
  readonly registerClient: (body: Uint8Array) => Promise<HttpReply>;
  /** Llama al MCP con un token que todavía no se guardó. */
  readonly callWithToken: (
    accessToken: string,
    body: Uint8Array,
  ) => Promise<HttpReply>;
  /** El último día guardado de la cuenta de un titular. */
  readonly readLastDay: (holderId: string) => Promise<IolAccountDay | null>;
  /** Códigos del gate de derechos; vacío si puede salir (`TM-15`). */
  readonly rightsBlockedBy: (door: IolDoor) => readonly string[];
  readonly now: () => string;
  readonly newId?: () => string;
  readonly sleep?: (ms: number) => Promise<void>;
};

export type IolLoginOutcome =
  | { readonly state: "connected" }
  /** IOL no aceptó usuario o contraseña (o pide algo más, como un segundo factor). */
  | { readonly state: "rejected"; readonly code: string }
  | { readonly state: "failed"; readonly code: string }
  /** El titular ya tiene otra cuenta atada. */
  | { readonly state: "account_mismatch" }
  /** Esa cuenta es de otro titular. */
  | { readonly state: "account_taken" }
  | { readonly state: "not_found" }
  | { readonly state: "rights_blocked" };

async function record(
  dependencies: Pick<IolConnectionDependencies, "store" | "now" | "newId">,
  holderId: string,
  kind: WealthConnectionEventKind,
  code: string,
): Promise<void> {
  await dependencies.store.recordEvent(holderId, {
    eventId: (dependencies.newId ?? randomUUID)(),
    kind,
    code,
    occurredAt: dependencies.now(),
  });
}

/** Un código cerrado para el log; nunca el mensaje, que podría citar algo. */
function failureCode(error: unknown): string {
  if (error instanceof SecretEnvelopeError) return `envelope_${error.code}`;
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    if (/^[a-z0-9_]{1,48}$/u.test(code)) return code;
  }
  return "unexpected";
}

function sealGrant(
  dependencies: Pick<IolConnectionDependencies, "tokenKey" | "newId">,
  owner: IolSecretOwner,
  grant: IolTokenGrant,
  updatedAt: string,
): StoredIolTokens {
  const seal = (kind: "access" | "refresh", token: string) =>
    sealIolToken(dependencies.tokenKey, owner, kind, token);
  return {
    accessEnvelope: seal("access", grant.accessToken),
    accessExpiresAt: grant.accessExpiresAt,
    refreshEnvelope: seal("refresh", grant.refreshToken),
    refreshExpiresAt: grant.refreshExpiresAt,
    envelopeVersion: IOL_TOKEN_ENVELOPE_VERSION,
    tokenVersion: (dependencies.newId ?? randomUUID)(),
    updatedAt,
  };
}

const MISFIT = {
  mismatch: { state: "account_mismatch" },
  taken: { state: "account_taken" },
  not_found: { state: "not_found" },
} as const satisfies Record<string, IolLoginOutcome>;

/**
 * La API, para la renta fija: el titular escribe su usuario y contraseña y se
 * cambian por una sesión de 20 minutos. No toca el permiso del asistente. Antes de mandarlos se comprueba que esa cuenta pueda ser suya.
 */
export async function connectIolHolder(
  dependencies: IolConnectionDependencies,
  input: IolCredentials & { readonly holderId: string },
): Promise<IolLoginOutcome> {
  const { holderId } = input;
  if (dependencies.rightsBlockedBy("api").length > 0) {
    return { state: "rights_blocked" };
  }

  const accountKey = iolAccountKey(dependencies.accountHmacKey, input.username);
  const fit = await dependencies.store.checkAccount(
    holderId,
    "api",
    accountKey,
  );
  if (fit !== "ok") return MISFIT[fit];

  const failed = async (
    state: "rejected" | "failed",
    code: string,
  ): Promise<IolLoginOutcome> => {
    await record(dependencies, holderId, "login_failed", code);
    return { state, code };
  };

  let grant: IolTokenGrant;
  let receivedAt: string;
  try {
    const response = await dependencies.requestToken(
      "api",
      passwordGrantBody({
        username: input.username,
        password: input.password,
      }),
    );
    if (response.status !== 200) {
      return failed(
        isIolCredentialRejection(response.status) ? "rejected" : "failed",
        iolRejectionCode(response.status, response.body),
      );
    }
    receivedAt = dependencies.now();
    grant = parseIolTokenResponse(response.body, receivedAt);
  } catch (error) {
    return failed("failed", failureCode(error));
  }

  const saved = await dependencies.store.saveLogin({
    holderId,
    door: "api",
    clientId: null,
    accountKey,
    assistantAllowed: null,
    authorizedAt: receivedAt,
    tokens: sealGrant(
      dependencies,
      { door: "api", holderId },
      grant,
      receivedAt,
    ),
  });
  if (saved !== "ok") return MISFIT[saved];

  await record(dependencies, holderId, "connected", "sheets");
  return { state: "connected" };
}

export type IolAuthorizationStart =
  | {
      readonly state: "redirect";
      readonly authorizeUrl: string;
      /** Va a la cookie; en la base queda su hash. */
      readonly oauthState: string;
    }
  | { readonly state: "failed"; readonly code: string }
  | { readonly state: "not_found" | "rights_blocked" };

/**
 * Prepara la autorización en la página de IOL: registra un cliente, y guarda por
 * diez minutos el `state` (su hash) y el verificador de PKCE (sellado).
 */
export async function startIolAuthorization(
  dependencies: IolConnectionDependencies,
  input: {
    readonly holderId: string;
    readonly assistantAllowed: boolean;
    readonly callbackUrl: string;
  },
): Promise<IolAuthorizationStart> {
  const { holderId, callbackUrl } = input;
  if (dependencies.rightsBlockedBy("mcp").length > 0) {
    return { state: "rights_blocked" };
  }
  const holders = await dependencies.store.listHolders();
  if (!holders.some((holder) => holder.holderId === holderId)) {
    return { state: "not_found" };
  }

  let clientId: string;
  try {
    const reply = await dependencies.registerClient(
      registrationBody(callbackUrl),
    );
    if (reply.status !== 200 && reply.status !== 201) {
      const code = mcpRejectionCode(reply.status, reply.body);
      await record(dependencies, holderId, "login_failed", code);
      return { state: "failed", code };
    }
    clientId = parseRegistration(reply.body);
  } catch (error) {
    const code = failureCode(error);
    await record(dependencies, holderId, "login_failed", code);
    return { state: "failed", code };
  }

  const { state, hash } = createOAuthState();
  const pkce = createPkce();
  const createdAt = dependencies.now();
  const issued = await dependencies.store.issueAuthorization({
    stateHash: hash,
    holderId,
    clientId,
    verifierEnvelope: sealIolToken(
      dependencies.tokenKey,
      { door: "mcp", holderId },
      "verifier",
      pkce.verifier,
    ),
    assistantAllowed: input.assistantAllowed,
    createdAt,
    expiresAt: new Date(
      Date.parse(createdAt) + OAUTH_STATE_TTL_MS,
    ).toISOString(),
  });
  if (!issued) return { state: "not_found" };
  return {
    state: "redirect",
    oauthState: state,
    authorizeUrl: buildIolAuthorizeUrl({
      clientId,
      callbackUrl,
      challenge: pkce.challenge,
      state,
    }),
  };
}

/** Cómo terminó la vuelta de IOL: un conjunto cerrado que viaja en la URL. */
export const IOL_AUTHORIZATION_OUTCOMES = [
  "connected",
  /** El titular no autorizó. */
  "denied",
  /** El `state` venció, ya se usó o no es el de este navegador. */
  "state_invalid",
  "code_invalid",
  "rights_blocked",
  "exchange_failed",
  /** El acceso no es de sólo lectura ni de «Confirmar operaciones». */
  "access_mode_refused",
  /** No se pudo saber de quién es la cuenta. */
  "identity_unavailable",
  "account_mismatch",
  "account_taken",
  "not_found",
] as const;
export type IolAuthorizationOutcome =
  (typeof IOL_AUTHORIZATION_OUTCOMES)[number];

/** Días de historia que alcanzan para saber qué cuenta se autorizó. */
const IDENTITY_DAYS = 30;
/** IOL no publica patrimonio de más de un año atrás. */
const HISTORY_LIMIT_DAYS = 364;

/** El mismo patrimonio, con la diferencia que deja un ajuste de IOL. */
function sameEquity(a: string, b: string): boolean {
  const [left, right] = [Number(a), Number(b)];
  return Math.abs(left - right) <= Math.max(1, Math.abs(right) * 0.01);
}

/**
 * Cierra la autorización. El token no se guarda hasta que IOL confirma con él
 * en qué modo está y que la cuenta es la de ese titular: en un navegador
 * con la sesión de otro, IOL autoriza la cuenta equivocada sin preguntar.
 */
export async function completeIolAuthorization(
  dependencies: IolConnectionDependencies,
  input: {
    readonly code: string | null;
    readonly error: string | null;
    readonly state: string | null;
    readonly cookieState: string | null;
    readonly callbackUrl: string;
  },
): Promise<IolAuthorizationOutcome> {
  const { store } = dependencies;
  const hash = hashOAuthState(input.state);
  if (hash === null || input.state !== input.cookieState) {
    return "state_invalid";
  }
  const authorization = await store.consumeAuthorization(
    hash,
    dependencies.now(),
  );
  if (authorization === null) return "state_invalid";
  const { holderId, clientId } = authorization;
  const owner: IolSecretOwner = { door: "mcp", holderId };

  const failed = async (
    outcome: IolAuthorizationOutcome,
    code: string = outcome,
  ) => {
    await record(dependencies, holderId, "login_failed", code);
    return outcome;
  };

  if (input.error !== null) return failed("denied");
  const code = parseIolAuthorizationCode(input.code);
  if (code === null) return failed("code_invalid");
  if (dependencies.rightsBlockedBy("mcp").length > 0) return "rights_blocked";

  let grant: IolTokenGrant;
  let receivedAt: string;
  try {
    const reply = await dependencies.requestToken(
      "mcp",
      mcpCodeForm({
        code,
        callbackUrl: input.callbackUrl,
        clientId,
        verifier: openIolToken(
          dependencies.tokenKey,
          owner,
          "verifier",
          authorization.verifierEnvelope,
        ),
      }),
    );
    if (reply.status !== 200) {
      return failed(
        "exchange_failed",
        mcpRejectionCode(reply.status, reply.body),
      );
    }
    receivedAt = dependencies.now();
    grant = parseMcpTokenResponse(reply.body, receivedAt);
  } catch (error) {
    return failed("exchange_failed", failureCode(error));
  }

  const call = async (tool: IolMcpTool, args?: Record<string, string>) => {
    const reply = await dependencies.callWithToken(
      grant.accessToken,
      mcpCallBody(tool, args),
    );
    return reply.status === 200 ? reply.body : null;
  };

  try {
    const body = await call("get_access_mode");
    const mode = body === null ? null : parseMcpAccessMode(body);
    if (mode === null || !mode.ok || mode.value === "refused") {
      return await failed("access_mode_refused");
    }
  } catch (error) {
    return failed("access_mode_refused", failureCode(error));
  }

  const holder = (await store.listHolders()).find(
    (candidate) => candidate.holderId === holderId,
  );
  if (holder === undefined) return "not_found";
  // La primera vez, lo guardado por la API dice qué cuenta tiene que ser.
  const known = holder.accountBound
    ? null
    : await dependencies.readLastDay(holderId);

  let accountKey: string;
  try {
    const today = buenosAiresDay(receivedAt);
    const recent = subtractDays(today, IDENTITY_DAYS);
    const oldest = subtractDays(today, HISTORY_LIMIT_DAYS);
    const wanted = known !== null && known.date < recent ? known.date : recent;
    const body = await call("get_aum_evolution", {
      from_date: wanted > oldest ? wanted : oldest,
      to_date: subtractDays(today, 1),
      country: "ARG",
    });
    const history = body === null ? null : parseMcpHistory(body);
    if (history === null || !history.ok || history.value.clientId === null) {
      return await failed(
        "identity_unavailable",
        history !== null && !history.ok ? history.code : undefined,
      );
    }
    if (known !== null) {
      const day = history.value.days.find(({ date }) => date === known.date);
      if (day === undefined) return await failed("identity_unavailable");
      if (!sameEquity(day.equityArs, known.equityArs)) {
        return await failed("account_mismatch");
      }
    }
    accountKey = iolClientKey(
      dependencies.accountHmacKey,
      history.value.clientId,
    );
  } catch (error) {
    return failed("identity_unavailable", failureCode(error));
  }

  const saved = await store.saveLogin({
    holderId,
    door: "mcp",
    clientId,
    accountKey,
    assistantAllowed: authorization.assistantAllowed,
    authorizedAt: receivedAt,
    tokens: sealGrant(dependencies, owner, grant, receivedAt),
  });
  if (saved === "not_found") return "not_found";
  if (saved !== "ok") return failed(MISFIT[saved].state);
  await record(
    dependencies,
    holderId,
    "connected",
    authorization.assistantAllowed ? "assistant_on" : "assistant_off",
  );
  return "connected";
}

export async function disconnectIolHolder(
  dependencies: Pick<IolConnectionDependencies, "store" | "now" | "newId">,
  holderId: string,
): Promise<boolean> {
  const removed = await dependencies.store.deleteConnections(holderId);
  if (removed) {
    await record(dependencies, holderId, "disconnected", "disconnected");
  }
  return removed;
}

export async function revokeHolderAssistant(
  dependencies: Pick<IolConnectionDependencies, "store" | "now" | "newId">,
  holderId: string,
): Promise<boolean> {
  const revoked = await dependencies.store.revokeAssistant(
    holderId,
    dependencies.now(),
  );
  if (revoked) {
    await record(
      dependencies,
      holderId,
      "assistant_revoked",
      "assistant_revoked",
    );
  }
  return revoked;
}

/** Más que el deadline de la puerta: un reclamo no vence con el pedido en vuelo. */
const REFRESH_CLAIM_MS = 30_000;
/** Quien no tiene el reclamo espera releyendo, hasta 5 segundos. */
const REFRESH_WAIT_STEP_MS = 250;
const REFRESH_WAIT_STEPS = 20;

/**
 * El access token de **ese** titular por **esa** puerta, renovado si le queda menos
 * de un minuto. `undefined` si no hay conexión, si IOL la rechazó o si la
 * renovación falló: la puerta lo niega como `credential_missing`.
 */
export async function provideIolAccessToken(
  dependencies: IolConnectionDependencies,
  owner: IolSecretOwner,
): Promise<string | undefined> {
  const { door, holderId } = owner;
  const sleep =
    dependencies.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (let step = 0; step <= REFRESH_WAIT_STEPS; step += 1) {
    const current = await dependencies.store.readConnection(holderId, door);
    if (current === null || current.rejectedAt !== null) return undefined;

    const now = dependencies.now();
    if (!iolAccessNeedsRefresh(current.accessExpiresAt, now)) {
      try {
        return openIolToken(
          dependencies.tokenKey,
          owner,
          "access",
          current.accessEnvelope,
        );
      } catch (error) {
        return reject(dependencies, owner, current, failureCode(error));
      }
    }

    if (dependencies.rightsBlockedBy(door).length > 0) return undefined;

    const claimedUntil = new Date(
      Date.parse(now) + REFRESH_CLAIM_MS,
    ).toISOString();
    const claimed = await dependencies.store.claimRefresh(
      holderId,
      door,
      now,
      claimedUntil,
    );
    if (claimed !== null) {
      const renewal = await renew(dependencies, owner, claimed, claimedUntil);
      if (renewal !== "reread") return renewal.token;
      continue;
    }

    // Otro pedido la está renovando: se espera a que escriba el token nuevo.
    if (step < REFRESH_WAIT_STEPS) await sleep(REFRESH_WAIT_STEP_MS);
  }

  return undefined;
}

async function reject(
  dependencies: IolConnectionDependencies,
  owner: IolSecretOwner,
  current: StoredIolConnection,
  code: string,
): Promise<undefined> {
  const { door, holderId } = owner;
  const marked = await dependencies.store.rejectRefresh(
    holderId,
    door,
    current.tokenVersion,
    dependencies.now(),
  );
  if (marked) await record(dependencies, holderId, "refresh_failed", code);
  return undefined;
}

/** `reread`: la fila cambió mientras tanto y manda lo que hay ahora. */
async function renew(
  dependencies: IolConnectionDependencies,
  owner: IolSecretOwner,
  current: StoredIolConnection,
  claimedUntil: string,
): Promise<{ readonly token: string | undefined } | "reread"> {
  const { store } = dependencies;
  const { door, holderId } = owner;
  const rejection = door === "mcp" ? mcpRejectionCode : iolRejectionCode;
  const transient = async (code: string) => {
    await store.releaseRefresh(holderId, door, claimedUntil);
    await record(dependencies, holderId, "refresh_failed", code);
    return { token: undefined };
  };

  let refreshToken: string;
  try {
    refreshToken = openIolToken(
      dependencies.tokenKey,
      owner,
      "refresh",
      current.refreshEnvelope,
    );
  } catch (error) {
    // Otra clave o una fila alterada: sólo un login nuevo lo arregla.
    await reject(dependencies, owner, current, failureCode(error));
    return { token: undefined };
  }

  let response: { readonly status: number; readonly body: Uint8Array };
  try {
    response = await dependencies.requestToken(
      door,
      door === "mcp"
        ? mcpRefreshForm(refreshToken, current.clientId ?? "")
        : refreshGrantBody(refreshToken),
    );
  } catch (error) {
    return transient(failureCode(error));
  }

  if (isIolCredentialRejection(response.status)) {
    // Un rechazo puede ser de un token que otro ya rotó: decide la versión.
    const marked = await store.rejectRefresh(
      holderId,
      door,
      current.tokenVersion,
      dependencies.now(),
    );
    if (!marked) return "reread";
    await record(
      dependencies,
      holderId,
      "refresh_failed",
      rejection(response.status, response.body),
    );
    return { token: undefined };
  }
  if (response.status !== 200) {
    return transient(rejection(response.status, response.body));
  }

  const receivedAt = dependencies.now();
  let grant: IolTokenGrant;
  try {
    grant = (door === "mcp" ? parseMcpTokenResponse : parseIolTokenResponse)(
      response.body,
      receivedAt,
    );
  } catch (error) {
    return transient(failureCode(error));
  }

  const tokens = sealGrant(dependencies, owner, grant, receivedAt);
  const write = () =>
    store.completeRefresh(holderId, door, current.tokenVersion, tokens);
  // El refresh anterior ya no sirve: una falla suelta de la base se reintenta
  // una vez. Si la primera sí había escrito, la segunda da `false` y se relee.
  const written = await write().catch(write);
  if (!written) return "reread";

  await record(dependencies, holderId, "access_refreshed", "access_refreshed");
  return { token: grant.accessToken };
}
