import { OAUTH_STATE_TTL_MS } from "@/modules/account-security/domain/oauth-state";
import { IOL_CALLBACK_PATH } from "@/modules/wealth/domain/iol-mcp-auth";

/** El `state` de la autorización con IOL, igual que el de Schwab (ADR 0076). */
export const IOL_STATE_COOKIE = "__Secure-iol-oauth-state";

export const IOL_STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: IOL_CALLBACK_PATH,
  maxAge: OAUTH_STATE_TTL_MS / 1000,
} as const;
