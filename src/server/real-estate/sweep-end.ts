import "server-only";

import { randomUUID } from "node:crypto";

import { afterResponse } from "@/server/transfer/after-response";

import type { ConfigHealth } from "@/modules/configuration/domain/config-health";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { CAPTURE_TOKEN_VARIABLE } from "@/modules/real-estate/domain/capture-token";
import { requestEvaluationWhenLocated } from "@/server/jobs/located-evaluation";
import { getSourceBudgetStore } from "@/server/persistence/get-source-budget-store";

import {
  handleSweepEndRequest,
  type SweepEndLog,
} from "./handle-sweep-end-request";

function logLine(entry: SweepEndLog) {
  console.info(JSON.stringify({ scope: "sweep-end", ...entry }));
}

/** La raíz de composición del endpoint: el health ya se resolvió en el request. */
export function serveSweepEnd(
  request: Request,
  health: ConfigHealth,
): Promise<Response> {
  const token = parseMcpAccessToken(process.env[CAPTURE_TOKEN_VARIABLE]);
  return handleSweepEndRequest(request, {
    health,
    tokenDigest: token.ok ? token.digest : null,
    budget: {
      consume: (sourceId, now) => getSourceBudgetStore().consume(sourceId, now),
    },
    // Ubica lo que el barrido trajo y después evalúa (`F15-11`).
    requestEvaluation: () =>
      requestEvaluationWhenLocated("sweep_end", (task) => afterResponse(task)),
    requestId: randomUUID(),
    clock: () => new Date().toISOString(),
    log: logLine,
  });
}
