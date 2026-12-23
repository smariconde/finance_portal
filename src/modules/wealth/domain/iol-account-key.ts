import { createHmac } from "node:crypto";

/**
 * La identidad de una cuenta de IOL en la base (`iol-account-key-1.0.0`,
 * ADR 0093, sección 3): HMAC-SHA256 del usuario con la subclave
 * `wealth-account-hmac`, en hex. El usuario no se guarda. Sirve para que dos
 * titulares no queden con la misma cuenta y para que reconectar no la cambie.
 */
export const IOL_ACCOUNT_KEY_VERSION = "iol-account-key-1.0.0";

export function iolAccountKey(subkey: Buffer, username: string): string {
  return createHmac("sha256", subkey)
    .update(`${IOL_ACCOUNT_KEY_VERSION}\n${username.trim().toLowerCase()}`)
    .digest("hex");
}
