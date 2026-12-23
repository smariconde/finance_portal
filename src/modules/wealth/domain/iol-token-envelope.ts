import {
  openSecret,
  sealSecret,
} from "@/modules/account-security/domain/secret-envelope";

/**
 * Sobre de un token de IOL (ADR 0093, sección 2). El AAD lleva el titular: un
 * sobre copiado a la fila de otro no abre, así que ni una escritura en la base
 * hace que una cuenta lea con la conexión de la otra.
 */
export const IOL_TOKEN_ENVELOPE_VERSION = "iol-token-envelope-1.0.0";

export type IolTokenKind = "access" | "refresh";

const aadOf = (holderId: string, kind: IolTokenKind) =>
  `iol:${holderId}:${kind}`;

export function sealIolToken(
  key: Buffer,
  holderId: string,
  kind: IolTokenKind,
  token: string,
): Buffer {
  return sealSecret(key, aadOf(holderId, kind), token);
}

export function openIolToken(
  key: Buffer,
  holderId: string,
  kind: IolTokenKind,
  envelope: Uint8Array,
): string {
  return openSecret(key, aadOf(holderId, kind), envelope);
}
