import { createHash, timingSafeEqual } from "node:crypto";

/**
 * El permiso de la ruta `/mcp` ([ADR 0078](../../../../docs/architecture/adr/0078-owner-read-only-mcp.md),
 * sección 5): `MCP_ACCESS_TOKEN`, al menos 32 bytes aleatorios en base64url,
 * como imprime `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`.
 *
 * No es autenticación de aplicación: no hay usuarios ni sesiones. Es una
 * credencial de máquina para una sola ruta, separada del secreto de bypass de
 * Vercel, que abre el proyecto entero.
 */
export const MCP_ACCESS_TOKEN_VARIABLE = "MCP_ACCESS_TOKEN";

/**
 * El token de sólo lectura (`F14-09`, enmienda de la ADR 0078 del
 * 2026-12-10): la misma regla que `MCP_ACCESS_TOKEN` y distinto de él. Abre
 * un servidor sin `write_note`, `prepare_change` ni `apply_change`, y es el
 * único que se acepta en la URL (`?token=`), para los clientes que no mandan
 * headers propios, como ChatGPT.
 */
export const MCP_READ_TOKEN_VARIABLE = "MCP_READ_TOKEN";

/** El parámetro de la URL que lleva el token de lectura. */
export const MCP_TOKEN_QUERY_PARAMETER = "token";

/** Lo que puede hacer un pedido que pasó la puerta: todo, o sólo leer. */
export type McpAccess = "full" | "read";

const MIN_TOKEN_BYTES = 32;
const BASE64URL = /^[A-Za-z0-9_-]{43,512}$/u;

export type McpAccessTokenResolution =
  | {
      readonly ok: true;
      /** SHA-256 del token: lo único que se compara, nunca el token. */
      readonly digest: Buffer;
    }
  | { readonly ok: false; readonly problem: "missing" | "invalid" };

/**
 * Lee el token del entorno. Un valor que no es base64url canónico o que
 * decodifica a menos de 32 bytes es `invalid`: nunca se rellena ni se acepta
 * una contraseña elegida a mano.
 */
export function parseMcpAccessToken(
  value: string | undefined,
): McpAccessTokenResolution {
  const trimmed = value?.trim() ?? "";

  if (trimmed.length === 0) return { ok: false, problem: "missing" };
  if (!BASE64URL.test(trimmed)) return { ok: false, problem: "invalid" };

  const bytes = Buffer.from(trimmed, "base64url");

  if (
    bytes.byteLength < MIN_TOKEN_BYTES ||
    bytes.toString("base64url") !== trimmed
  ) {
    return { ok: false, problem: "invalid" };
  }

  return { ok: true, digest: sha256(trimmed) };
}

export type McpTokens = {
  readonly full: McpAccessTokenResolution;
  readonly read: McpAccessTokenResolution;
  /** Los dos válidos y el mismo valor: una configuración rota. */
  readonly identical: boolean;
};

/** Los dos tokens del entorno, leídos con la misma regla. */
export function parseMcpTokens(
  environment: Readonly<Record<string, string | undefined>>,
): McpTokens {
  const full = parseMcpAccessToken(environment[MCP_ACCESS_TOKEN_VARIABLE]);
  const read = parseMcpAccessToken(environment[MCP_READ_TOKEN_VARIABLE]);
  return {
    full,
    read,
    identical: full.ok && read.ok && timingSafeEqual(full.digest, read.digest),
  };
}

/**
 * Si el header `Authorization` trae el token. Compara los SHA-256 con
 * `timingSafeEqual`, así que ni el largo ni el prefijo del valor se filtran
 * por tiempo. Un esquema que no es `Bearer` no coincide.
 */
export function bearerMatches(
  authorization: string | null,
  expectedDigest: Buffer,
): boolean {
  const match = /^Bearer ([^\s]{1,1024})$/u.exec(authorization?.trim() ?? "");
  const presented = sha256(match?.[1] ?? "");

  return timingSafeEqual(presented, expectedDigest) && match !== null;
}

/**
 * El permiso de un pedido a `/mcp` (`mcp-access-1.0.0`):
 *
 * - con header `Authorization`, decide el header: el token completo da
 *   `full`, el de lectura `read`, cualquier otro valor `null` —un header
 *   malo nunca cae a la URL—;
 * - sin header, la URL sólo puede traer el token de **lectura**: el completo
 *   en la URL no abre nada, así una URL filtrada nunca escribe;
 * - un token sin configurar (`null`) no coincide con nada.
 *
 * Cada comparación es de SHA-256 en tiempo constante.
 */
export function resolveMcpAccess(
  presented: {
    readonly authorization: string | null;
    readonly queryToken: string | null;
  },
  digests: { readonly full: Buffer | null; readonly read: Buffer | null },
): McpAccess | null {
  if (presented.authorization !== null) {
    const full =
      digests.full !== null &&
      bearerMatches(presented.authorization, digests.full);
    const read =
      digests.read !== null &&
      bearerMatches(presented.authorization, digests.read);
    return full ? "full" : read ? "read" : null;
  }

  if (presented.queryToken === null || digests.read === null) return null;

  const value = presented.queryToken.length <= 1024 ? presented.queryToken : "";
  return timingSafeEqual(sha256(value), digests.read) && value.length > 0
    ? "read"
    : null;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}
