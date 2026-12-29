import "server-only";

import { randomUUID } from "node:crypto";

import {
  deriveTradingSubkey,
  parseTradingSecretKey,
} from "@/modules/account-security/domain/trading-secret-key";
import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { savingsAccountKey } from "@/modules/savings/domain/savings-account-key";
import { SAVINGS_TOKEN_VARIABLE } from "@/modules/savings/domain/savings-token";
import { getSavingsStore } from "@/server/persistence/trading/get-savings-store";
import { getTradingSourceBudgetStore } from "@/server/persistence/trading/get-trading-source-budget-store";

import {
  handleSavingsReadingRequest,
  type SavingsReadingLog,
} from "./handle-savings-reading-request";

/** Un registro por línea, sin montos ni cuenta (`TM-16`). */
function logLine(entry: SavingsReadingLog) {
  console.info(JSON.stringify({ scope: "savings-reading", ...entry }));
}

function accountKeyOf(account: string): string {
  const key = parseTradingSecretKey(process.env.TRADING_SECRET_KEY);
  if (!key.ok) throw new Error("The trading secret key is not configured.");
  return savingsAccountKey(
    deriveTradingSubkey(key.key, "savings-account-hmac"),
    account,
  );
}

/** La raíz de composición del endpoint: el health ya se resolvió en el request. */
export function serveSavingsReading(
  request: Request,
  health: ConfigHealth,
): Promise<Response> {
  const token = parseMcpAccessToken(process.env[SAVINGS_TOKEN_VARIABLE]);
  return handleSavingsReadingRequest(request, {
    health,
    tokenDigest: token.ok ? token.digest : null,
    budget: {
      consume: (sourceId, now) =>
        getTradingSourceBudgetStore().consume(sourceId, now),
    },
    accountKeyOf,
    store: getSavingsStore,
    requestId: randomUUID(),
    clock: () => new Date().toISOString(),
    log: logLine,
  });
}
