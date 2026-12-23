import "server-only";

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
import { IOL_TOKEN_URL } from "@/modules/wealth/domain/iol-auth";
import { getTradingEgressFetch } from "@/server/egress/get-trading-egress-fetch";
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

/** Las dos fuentes de IOL tienen que poder salir (`TM-15`). */
export function iolRightsBlockedBy(): readonly string[] {
  return ["iol-oauth", "iol-api"].flatMap((sourceId) => {
    const entry = DEMO_SOURCE_REGISTRY.find(
      (candidate) => candidate.sourceId === sourceId,
    );
    if (!entry) return ["source_not_registered"];
    return evaluateIngestionRights(entry, {
      storesRawPayload: false,
      storesNormalizedValues: true,
      publicDisplay: false,
    }).blockedBy;
  });
}

export function getIolConnectionDependencies(): IolConnectionDependencies {
  if (!servesWealthAccounts(getConfigHealth(process.env))) {
    throw new IolUnavailableError();
  }
  const key = parseTradingSecretKey(process.env.TRADING_SECRET_KEY);
  if (!key.ok) throw new IolUnavailableError();

  const egress = getTradingEgressFetch();

  return {
    store: getWealthHolderStore(),
    tokenKey: deriveTradingSubkey(key.key, "iol-token-encryption"),
    accountHmacKey: deriveTradingSubkey(key.key, "wealth-account-hmac"),
    rightsBlockedBy: iolRightsBlockedBy,
    now: () => new Date().toISOString(),
    requestToken: async (body) => {
      const response = await egress({
        sourceId: "iol-oauth",
        url: IOL_TOKEN_URL,
        method: "POST",
        body,
        contentType: "application/json",
        accept: "application/json",
      });
      return { status: response.status, body: response.body };
    },
  };
}

/**
 * El proveedor que usa la puerta para `iol-api`: el token de **ese** titular.
 * Sin configuración o sin conexión es `undefined` y la puerta se niega.
 */
export async function provideIolAccessTokenForEgress(
  holderId: string,
): Promise<string | undefined> {
  let dependencies: IolConnectionDependencies;
  try {
    dependencies = getIolConnectionDependencies();
  } catch {
    return undefined;
  }
  return provideIolAccessToken(dependencies, holderId);
}
