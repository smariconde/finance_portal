import { randomUUID } from "node:crypto";

import { SecretEnvelopeError } from "@/modules/account-security/domain/secret-envelope";
import { iolAccountKey } from "@/modules/wealth/domain/iol-account-key";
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
import {
  IOL_TOKEN_ENVELOPE_VERSION,
  openIolToken,
  sealIolToken,
} from "@/modules/wealth/domain/iol-token-envelope";

import type {
  StoredIolConnection,
  StoredIolTokens,
  WealthConnectionEventKind,
  WealthHolderStore,
} from "./wealth-holder-store";

/**
 * Conexión de cada titular con IOL (ADR 0093), sin red ni base propias. Lo que
 * sale de acá son códigos cerrados: nunca un token, un usuario ni una
 * contraseña.
 */
export const IOL_CONNECTION_SERVICE_VERSION = "iol-connection-1.0.0";

export type IolConnectionDependencies = {
  readonly store: WealthHolderStore;
  /** Subclave `iol-token-encryption`. */
  readonly tokenKey: Buffer;
  /** Subclave `wealth-account-hmac`. */
  readonly accountHmacKey: Buffer;
  /** `POST` a `/auth/token` por la puerta (fuente `iol-oauth`). */
  readonly requestToken: (
    body: Uint8Array,
  ) => Promise<{ readonly status: number; readonly body: Uint8Array }>;
  /** Códigos del gate de derechos; vacío si puede salir (`TM-15`). */
  readonly rightsBlockedBy: () => readonly string[];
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
  holderId: string,
  grant: IolTokenGrant,
  updatedAt: string,
): StoredIolTokens {
  const seal = (kind: "access" | "refresh", token: string) =>
    sealIolToken(dependencies.tokenKey, holderId, kind, token);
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
 * El titular escribe su usuario y contraseña una vez y se cambian por tokens.
 * Antes de mandarlos se comprueba que esa cuenta pueda ser suya.
 */
export async function connectIolHolder(
  dependencies: IolConnectionDependencies,
  input: IolCredentials & {
    readonly holderId: string;
    readonly assistantAllowed: boolean;
  },
): Promise<IolLoginOutcome> {
  const { holderId } = input;
  if (dependencies.rightsBlockedBy().length > 0) {
    return { state: "rights_blocked" };
  }

  const accountKey = iolAccountKey(dependencies.accountHmacKey, input.username);
  const fit = await dependencies.store.checkAccount(holderId, accountKey);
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
    accountKey,
    assistantAllowed: input.assistantAllowed,
    authorizedAt: receivedAt,
    tokens: sealGrant(dependencies, holderId, grant, receivedAt),
  });
  if (saved !== "ok") return MISFIT[saved];

  await record(
    dependencies,
    holderId,
    "connected",
    input.assistantAllowed ? "assistant_on" : "assistant_off",
  );
  return { state: "connected" };
}

export async function disconnectIolHolder(
  dependencies: Pick<IolConnectionDependencies, "store" | "now" | "newId">,
  holderId: string,
): Promise<boolean> {
  const removed = await dependencies.store.deleteConnection(holderId);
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
 * El access token de **ese** titular para la puerta, renovado si le queda menos
 * de un minuto. `undefined` si no hay conexión, si IOL la rechazó o si la
 * renovación falló: la puerta lo niega como `credential_missing`.
 */
export async function provideIolAccessToken(
  dependencies: IolConnectionDependencies,
  holderId: string,
): Promise<string | undefined> {
  const sleep =
    dependencies.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (let step = 0; step <= REFRESH_WAIT_STEPS; step += 1) {
    const current = await dependencies.store.readConnection(holderId);
    if (current === null || current.rejectedAt !== null) return undefined;

    const now = dependencies.now();
    if (!iolAccessNeedsRefresh(current.accessExpiresAt, now)) {
      try {
        return openIolToken(
          dependencies.tokenKey,
          holderId,
          "access",
          current.accessEnvelope,
        );
      } catch (error) {
        return reject(dependencies, holderId, current, failureCode(error));
      }
    }

    if (dependencies.rightsBlockedBy().length > 0) return undefined;

    const claimedUntil = new Date(
      Date.parse(now) + REFRESH_CLAIM_MS,
    ).toISOString();
    const claimed = await dependencies.store.claimRefresh(
      holderId,
      now,
      claimedUntil,
    );
    if (claimed !== null) {
      const renewal = await renew(
        dependencies,
        holderId,
        claimed,
        claimedUntil,
      );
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
  holderId: string,
  current: StoredIolConnection,
  code: string,
): Promise<undefined> {
  const marked = await dependencies.store.rejectRefresh(
    holderId,
    current.tokenVersion,
    dependencies.now(),
  );
  if (marked) await record(dependencies, holderId, "refresh_failed", code);
  return undefined;
}

/** `reread`: la fila cambió mientras tanto y manda lo que hay ahora. */
async function renew(
  dependencies: IolConnectionDependencies,
  holderId: string,
  current: StoredIolConnection,
  claimedUntil: string,
): Promise<{ readonly token: string | undefined } | "reread"> {
  const { store } = dependencies;
  const transient = async (code: string) => {
    await store.releaseRefresh(holderId, claimedUntil);
    await record(dependencies, holderId, "refresh_failed", code);
    return { token: undefined };
  };

  let refreshToken: string;
  try {
    refreshToken = openIolToken(
      dependencies.tokenKey,
      holderId,
      "refresh",
      current.refreshEnvelope,
    );
  } catch (error) {
    // Otra clave o una fila alterada: sólo un login nuevo lo arregla.
    await reject(dependencies, holderId, current, failureCode(error));
    return { token: undefined };
  }

  let response: { readonly status: number; readonly body: Uint8Array };
  try {
    response = await dependencies.requestToken(refreshGrantBody(refreshToken));
  } catch (error) {
    return transient(failureCode(error));
  }

  if (isIolCredentialRejection(response.status)) {
    // Un rechazo puede ser de un token que otro ya rotó: decide la versión.
    const marked = await store.rejectRefresh(
      holderId,
      current.tokenVersion,
      dependencies.now(),
    );
    if (!marked) return "reread";
    await record(
      dependencies,
      holderId,
      "refresh_failed",
      iolRejectionCode(response.status, response.body),
    );
    return { token: undefined };
  }
  if (response.status !== 200) {
    return transient(iolRejectionCode(response.status, response.body));
  }

  const receivedAt = dependencies.now();
  let grant: IolTokenGrant;
  try {
    grant = parseIolTokenResponse(response.body, receivedAt);
  } catch (error) {
    return transient(failureCode(error));
  }

  const tokens = sealGrant(dependencies, holderId, grant, receivedAt);
  const write = () =>
    store.completeRefresh(holderId, current.tokenVersion, tokens);
  // El refresh anterior ya no sirve: una falla suelta de la base se reintenta
  // una vez. Si la primera sí había escrito, la segunda da `false` y se relee.
  const written = await write().catch(write);
  if (!written) return "reread";

  await record(dependencies, holderId, "access_refreshed", "access_refreshed");
  return { token: grant.accessToken };
}
