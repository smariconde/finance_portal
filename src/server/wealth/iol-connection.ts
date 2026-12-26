import "server-only";

import { randomUUID } from "node:crypto";

import {
  deriveTradingSubkey,
  parseTradingSecretKey,
} from "@/modules/account-security/domain/trading-secret-key";
import {
  getConfigHealth,
  servesWealthAccounts,
} from "@/modules/configuration/domain/config-health";
import { evaluateIngestionRights } from "@/modules/ingestion/domain/source-registry-entry";
import { DEMO_SOURCE_REGISTRY } from "@/modules/ingestion/infrastructure/demo-source-registry";
import {
  provideIolAccessToken,
  type IolConnectionDependencies,
} from "@/modules/wealth/application/iol-connection-service";
import { callIolMcp } from "@/modules/wealth/application/wealth-sync-service";
import { IOL_TOKEN_URL } from "@/modules/wealth/domain/iol-auth";
import type { IolDoor } from "@/modules/wealth/domain/iol-door";
import {
  IOL_CALLBACK_PATH,
  IOL_MCP_REGISTER_URL,
  IOL_MCP_TOKEN_URL,
} from "@/modules/wealth/domain/iol-mcp-auth";
import { getTradingEgressFetch } from "@/server/egress/get-trading-egress-fetch";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

/**
 * Raíz de composición de las cuentas de IOL (ADR 0093). Lee la clave en el
 * request, nunca en el build, y no devuelve ni la clave ni un token: las
 * acciones reciben códigos.
 */
export class IolUnavailableError extends Error {
  constructor() {
    super("The IOL accounts are not configured on this runtime.");
    this.name = "IolUnavailableError";
  }
}

const DOOR_SOURCES: Record<IolDoor, readonly string[]> = {
  mcp: ["iol-mcp-oauth", "iol-mcp"],
  api: ["iol-oauth", "iol-api"],
};

/** Las dos fuentes de esa puerta tienen que poder salir (`TM-15`). */
export function iolRightsBlockedBy(door: IolDoor): readonly string[] {
  return DOOR_SOURCES[door].flatMap(rightsBlockedBy);
}

export function rightsBlockedBy(sourceId: string): readonly string[] {
  const entry = DEMO_SOURCE_REGISTRY.find(
    (candidate) => candidate.sourceId === sourceId,
  );
  if (!entry) return ["source_not_registered"];
  return evaluateIngestionRights(entry, {
    storesRawPayload: false,
    storesNormalizedValues: true,
    publicDisplay: false,
  }).blockedBy;
}

/**
 * Tokens recién recibidos que todavía no se guardaron: la puerta sólo toma un
 * bearer de su proveedor, así que viven acá, por un UUID que no es de nadie, lo
 * que dura una llamada.
 */
const pendingTokens = new Map<string, string>();

export function getIolConnectionDependencies(): IolConnectionDependencies {
  if (!servesWealthAccounts(getConfigHealth(process.env))) {
    throw new IolUnavailableError();
  }
  const key = parseTradingSecretKey(process.env.TRADING_SECRET_KEY);
  if (!key.ok) throw new IolUnavailableError();

  const egress = getTradingEgressFetch();
  const post = async (
    sourceId: string,
    url: string,
    body: Uint8Array,
    contentType: string,
  ) => {
    const response = await egress({
      sourceId,
      url,
      method: "POST",
      body,
      contentType,
      accept: "application/json",
    });
    return { status: response.status, body: response.body };
  };

  return {
    store: getWealthHolderStore(),
    tokenKey: deriveTradingSubkey(key.key, "iol-token-encryption"),
    accountHmacKey: deriveTradingSubkey(key.key, "wealth-account-hmac"),
    rightsBlockedBy: iolRightsBlockedBy,
    now: () => new Date().toISOString(),
    requestToken: (door, body) =>
      door === "mcp"
        ? post(
            "iol-mcp-oauth",
            IOL_MCP_TOKEN_URL,
            body,
            "application/x-www-form-urlencoded",
          )
        : post("iol-oauth", IOL_TOKEN_URL, body, "application/json"),
    registerClient: (body) =>
      post("iol-mcp-oauth", IOL_MCP_REGISTER_URL, body, "application/json"),
    callWithToken: async (accessToken, body) => {
      const subject = randomUUID();
      pendingTokens.set(subject, accessToken);
      try {
        return await callIolMcp(egress, subject, body);
      } finally {
        pendingTokens.delete(subject);
      }
    },
    readLastDay: async (holderId) =>
      (await getWealthAccountStore().readState(holderId)).lastDay,
  };
}

async function provide(
  door: IolDoor,
  holderId: string,
): Promise<string | undefined> {
  let dependencies: IolConnectionDependencies;
  try {
    dependencies = getIolConnectionDependencies();
  } catch {
    return undefined;
  }
  return provideIolAccessToken(dependencies, { door, holderId });
}

/**
 * Los proveedores que usa la puerta: el token de **ese** titular. Sin
 * configuración o sin conexión es `undefined` y la puerta se niega.
 */
export const provideIolAccessTokenForEgress = (holderId: string) =>
  provide("api", holderId);

export const provideIolMcpAccessTokenForEgress = async (subject: string) =>
  pendingTokens.get(subject) ?? provide("mcp", subject);

/**
 * La dirección a la que IOL devuelve al titular. El host del pedido sólo se usa
 * si es uno que este deployment declara; fuera de Vercel, sólo la máquina local.
 */
export function iolCallbackUrl(
  host: string | null,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  if (host === null) return null;
  let url: URL;
  try {
    url = new URL(`https://${host}${IOL_CALLBACK_PATH}`);
  } catch {
    return null;
  }
  if (url.host !== host.toLowerCase()) return null;
  const allowed =
    environment.VERCEL === "1"
      ? [
          environment.VERCEL_PROJECT_PRODUCTION_URL,
          environment.VERCEL_URL,
          environment.VERCEL_BRANCH_URL,
        ].map((value) => value?.trim().toLowerCase())
      : ["127.0.0.1", "localhost"];
  return allowed.includes(environment.VERCEL === "1" ? url.host : url.hostname)
    ? url.toString()
    : null;
}
