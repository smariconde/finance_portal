import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import {
  IolTokenResponseError,
  tokenValueSchema,
  type IolTokenGrant,
} from "./iol-auth";

/**
 * OAuth del MCP de IOL (`iol-mcp-auth-1.0.0`, ADR 0093), sin red: cliente público
 * registrado al conectar, código con PKCE y refresh que rota en cada uso. El
 * titular escribe su contraseña en la página de IOL; Torii no la ve.
 */
export const IOL_MCP_AUTH_VERSION = "iol-mcp-auth-1.0.0";

export const IOL_MCP_ORIGIN = "https://mcp.invertironline.com";
export const IOL_MCP_REGISTER_URL = `${IOL_MCP_ORIGIN}/register`;
export const IOL_MCP_TOKEN_URL = `${IOL_MCP_ORIGIN}/token`;
const AUTHORIZE_URL = `${IOL_MCP_ORIGIN}/authorize`;

export const IOL_CALLBACK_PATH = "/configuracion/patrimonio/iol/callback";

const encode = (text: string) => new TextEncoder().encode(text);
const form = (fields: Record<string, string>) =>
  encode(new URLSearchParams(fields).toString());

/** El nombre lo ve el titular al autorizar; no dice de quién es el portal. */
export function registrationBody(callbackUrl: string): Uint8Array {
  return encode(
    JSON.stringify({
      client_name: "Cliente MCP (sólo lectura)",
      redirect_uris: [callbackUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  );
}

const clientIdSchema = z.string().regex(/^[A-Za-z0-9_.:-]{8,128}$/u);

function readJson(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new IolTokenResponseError("token_not_json");
  }
}

function check<T>(schema: z.ZodType<T>, body: Uint8Array): T {
  const parsed = schema.safeParse(readJson(body));
  if (parsed.success) return parsed.data;
  throw new IolTokenResponseError(
    "token_unexpected_shape",
    parsed.error.issues.map((issue) => issue.path.join(".")).join("; "),
  );
}

export function parseRegistration(body: Uint8Array): string {
  return check(z.object({ client_id: clientIdSchema }), body).client_id;
}

export type Pkce = { readonly verifier: string; readonly challenge: string };

export function createPkce(random: Buffer = randomBytes(48)): Pkce {
  const verifier = random.toString("base64url");
  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function buildIolAuthorizeUrl(input: {
  readonly clientId: string;
  readonly callbackUrl: string;
  readonly challenge: string;
  readonly state: string;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: input.clientId,
    redirect_uri: input.callbackUrl,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    state: input.state,
    resource: IOL_MCP_ORIGIN,
  }).toString();
  return url.toString();
}

export function parseIolAuthorizationCode(value: string | null): string | null {
  return value !== null && /^[\x21-\x7e]{8,2048}$/u.test(value) ? value : null;
}

export function mcpCodeForm(input: {
  readonly code: string;
  readonly callbackUrl: string;
  readonly clientId: string;
  readonly verifier: string;
}): Uint8Array {
  return form({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.callbackUrl,
    client_id: input.clientId,
    code_verifier: input.verifier,
    resource: IOL_MCP_ORIGIN,
  });
}

export function mcpRefreshForm(
  refreshToken: string,
  clientId: string,
): Uint8Array {
  return form({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    resource: IOL_MCP_ORIGIN,
  });
}

/** Tolera campos nuevos, como la de la API: el refresh anterior ya no sirve. */
const tokenResponseSchema = z.object({
  access_token: tokenValueSchema,
  refresh_token: tokenValueSchema,
  token_type: z.string().regex(/^bearer$/iu),
  expires_in: z.number().min(60).max(86_400),
});

/**
 * IOL no dice cuándo vence el refresh token: es opaco. Medido: se renovó después
 * de doce horas sin uso. Queda sin fecha y manda el rechazo de IOL.
 */
export function parseMcpTokenResponse(
  body: Uint8Array,
  receivedAt: string,
): IolTokenGrant {
  const token = check(tokenResponseSchema, body);
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    accessExpiresAt: new Date(
      Date.parse(receivedAt) + token.expires_in * 1000,
    ).toISOString(),
    refreshExpiresAt: null,
  };
}

/** `{"error":"invalid_grant"}` → `http_400:invalid_grant`, sin la descripción. */
export function mcpRejectionCode(status: number, body: Uint8Array): string {
  try {
    const parsed = z
      .object({ error: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/u) })
      .safeParse(readJson(body));
    if (parsed.success) return `http_${status}:${parsed.data.error}`;
  } catch {
    // Sin JSON queda el estado.
  }
  return `http_${status}`;
}
