import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Sobre de un secreto en reposo: AES-256-GCM con un IV aleatorio de 12 bytes por
 * sellado (ADR 0076, sección 5). Lo comparten Schwab e IOL; cada uno pone su
 * clave y su AAD.
 *
 * Formato, en un solo `bytea`: `[formato (1)][IV (12)][tag (16)][cifrado]`. El
 * byte de formato permite cambiar el sobre sin adivinar cómo se escribió uno
 * viejo. El AAD ata el sobre a su uso: copiado a otra columna o a otra fila, no
 * abre.
 */
const FORMAT = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 1 + IV_BYTES + TAG_BYTES;

export class SecretEnvelopeError extends Error {
  readonly code: "format" | "authentication";

  constructor(code: "format" | "authentication") {
    // Nunca el contenido: ni el sobre ni lo que debería haber adentro.
    super(`The secret envelope could not be opened (${code}).`);
    this.name = "SecretEnvelopeError";
    this.code = code;
  }
}

export function sealSecret(
  key: Buffer,
  aad: string,
  secret: string,
  iv: Buffer = randomBytes(IV_BYTES),
): Buffer {
  if (iv.byteLength !== IV_BYTES) throw new Error("The IV must be 12 bytes.");

  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);

  return Buffer.concat([
    Buffer.from([FORMAT]),
    iv,
    cipher.getAuthTag(),
    ciphertext,
  ]);
}

export function openSecret(
  key: Buffer,
  aad: string,
  envelope: Uint8Array,
): string {
  const bytes = Buffer.from(envelope);

  if (bytes.byteLength <= HEADER_BYTES || bytes[0] !== FORMAT) {
    throw new SecretEnvelopeError("format");
  }

  const iv = bytes.subarray(1, 1 + IV_BYTES);
  const tag = bytes.subarray(1 + IV_BYTES, HEADER_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([
      decipher.update(bytes.subarray(HEADER_BYTES)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new SecretEnvelopeError("authentication");
  }
}
