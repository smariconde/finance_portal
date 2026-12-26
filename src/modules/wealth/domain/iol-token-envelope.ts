import {
  openSecret,
  sealSecret,
} from "@/modules/account-security/domain/secret-envelope";

import type { IolDoor } from "./iol-door";

/**
 * Sobre de un token de IOL (ADR 0093, sección 2). El AAD lleva la puerta y el
 * titular: un sobre copiado a la fila de otro, o a la otra puerta, no abre.
 */
export const IOL_TOKEN_ENVELOPE_VERSION = "iol-token-envelope-1.0.0";

/** `verifier` es el de PKCE, mientras el titular autoriza en la página de IOL. */
export type IolSecretKind = "access" | "refresh" | "verifier";

export type IolSecretOwner = {
  readonly door: IolDoor;
  readonly holderId: string;
};

const aadOf = ({ door, holderId }: IolSecretOwner, kind: IolSecretKind) =>
  `${door === "api" ? "iol" : "iol-mcp"}:${holderId}:${kind}`;

export function sealIolToken(
  key: Buffer,
  owner: IolSecretOwner,
  kind: IolSecretKind,
  token: string,
): Buffer {
  return sealSecret(key, aadOf(owner, kind), token);
}

export function openIolToken(
  key: Buffer,
  owner: IolSecretOwner,
  kind: IolSecretKind,
  envelope: Uint8Array,
): string {
  return openSecret(key, aadOf(owner, kind), envelope);
}
