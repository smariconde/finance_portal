import {
  openSecret,
  sealSecret,
  SecretEnvelopeError,
} from "@/modules/account-security/domain/secret-envelope";

/**
 * Sobre de un token de Schwab en reposo (ADR 0076, sección 5), sobre el sobre
 * común de las cuentas (`secret-envelope`).
 *
 * El AAD ata el sobre a su uso —`schwab:access` o `schwab:refresh`—: un sobre
 * copiado de una columna a la otra no abre, así que nadie con acceso de
 * escritura a la base puede hacer pasar un refresh token por un access token.
 */
export const TOKEN_ENVELOPE_VERSION = "schwab-token-envelope-1.0.0";

export type TokenKind = "access" | "refresh";

export { SecretEnvelopeError as TokenEnvelopeError };

export function sealToken(
  key: Buffer,
  kind: TokenKind,
  token: string,
  iv?: Buffer,
): Buffer {
  return sealSecret(key, `schwab:${kind}`, token, iv);
}

export function openToken(
  key: Buffer,
  kind: TokenKind,
  envelope: Uint8Array,
): string {
  return openSecret(key, `schwab:${kind}`, envelope);
}
