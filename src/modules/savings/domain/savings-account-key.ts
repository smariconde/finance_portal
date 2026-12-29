import { createHmac } from "node:crypto";

/**
 * La identidad de la cuenta de Balanz en la base (`savings-account-key-1.0.0`, ADR
 * 0094): HMAC-SHA256 del número con la subclave `savings-account-hmac`, en hex. El
 * número no se guarda ni se escribe en un registro.
 */
export const SAVINGS_ACCOUNT_KEY_VERSION = "savings-account-key-1.0.0";

export function savingsAccountKey(subkey: Buffer, account: string): string {
  return createHmac("sha256", subkey)
    .update(`${SAVINGS_ACCOUNT_KEY_VERSION}\n${account}`)
    .digest("hex");
}
