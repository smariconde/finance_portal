import { describe, expect, it, vi } from "vitest";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import type { SourceRequestVerdict } from "@/modules/ingestion/domain/source-budget";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import type { EvaluationStatus } from "@/modules/real-estate/application/real-estate-evaluation-job";
import { CAPTURE_EXTENSION_ORIGIN } from "@/modules/real-estate/domain/capture-request";

import {
  handleSweepEndRequest,
  type SweepEndRequestDependencies,
} from "./handle-sweep-end-request";

const TOKEN = Buffer.alloc(32, 7).toString("base64url");
const DIGEST = (() => {
  const parsed = parseMcpAccessToken(TOKEN);
  if (!parsed.ok) throw new Error("fixture token must parse");
  return parsed.digest;
})();
const PERSONAL = getConfigHealth({
  APP_MODE: "personal",
  APP_RUNTIME_ACCESS: "local",
  DATABASE_URL: "postgres://pooled",
  CAPTURE_TOKEN: TOKEN,
});
const ENDPOINT =
  "https://finance-portal-flame.vercel.app/api/inmuebles/evaluacion";

function dependencies(overrides: Partial<SweepEndRequestDependencies> = {}) {
  const logs: unknown[] = [];
  const requestEvaluation = vi.fn(async (): Promise<EvaluationStatus> => ({
    state: "running",
  }));
  const consume = vi.fn(async (): Promise<SourceRequestVerdict> => ({
    status: "allowed",
    used: 1,
    remaining: 299,
  }));
  const deps: SweepEndRequestDependencies = {
    health: PERSONAL,
    tokenDigest: DIGEST,
    budget: { consume },
    requestEvaluation,
    requestId: "req-1",
    clock: () => "2026-12-17T13:00:00.000Z",
    log: (entry) => logs.push(entry),
    ...overrides,
  };
  return { deps, logs, requestEvaluation, consume };
}

function post(
  query = "",
  headers: Record<string, string> = {},
  method = "POST",
  body?: string,
): Request {
  return new Request(`${ENDPOINT}${query}`, {
    method,
    body,
    headers: {
      origin: CAPTURE_EXTENSION_ORIGIN,
      authorization: `Bearer ${TOKEN}`,
      ...headers,
    },
  });
}

describe("POST /api/inmuebles/evaluacion", () => {
  it("con las puertas abiertas encola la evaluación y responde sólo su estado", async () => {
    const { deps, requestEvaluation, consume, logs } = dependencies();
    const response = await handleSweepEndRequest(post(), deps);

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ state: "running" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe("req-1");
    expect(requestEvaluation).toHaveBeenCalledTimes(1);
    expect(consume).toHaveBeenCalledWith(
      "inmuebles-captura",
      "2026-12-17T13:00:00.000Z",
    );
    expect(logs).toEqual([
      {
        requestId: "req-1",
        event: "sweep_end_request",
        status: 202,
        outcome: "running",
      },
    ]);
  });

  it("un cuerpo vacío pero presente, como lo entrega Vercel, no es un cuerpo", async () => {
    const { deps, requestEvaluation } = dependencies();
    const response = await handleSweepEndRequest(
      post("", { "content-length": "0" }, "POST", ""),
      deps,
    );
    expect(response.status).toBe(202);
    expect(requestEvaluation).toHaveBeenCalledTimes(1);
  });

  it("rechaza sin abrir la base: otro método, otro origen, sin token, con cuerpo o query", async () => {
    const cases: [Request, number][] = [
      [post("", {}, "GET"), 405],
      [post("", { origin: "https://example.com" }), 403],
      [post("", { authorization: "Bearer nope" }), 401],
      [post("?x=1"), 400],
      [post("", {}, "POST", "{}"), 400],
    ];
    for (const [request, status] of cases) {
      const { deps, requestEvaluation } = dependencies();
      const response = await handleSweepEndRequest(request, deps);
      expect(response.status).toBe(status);
      expect(requestEvaluation).not.toHaveBeenCalled();
    }
  });

  it("sin CAPTURE_TOKEN o en un runtime trabado no existe", async () => {
    const { deps, requestEvaluation } = dependencies({ tokenDigest: null });
    expect((await handleSweepEndRequest(post(), deps)).status).toBe(404);
    expect(requestEvaluation).not.toHaveBeenCalled();
  });

  it("una falla de la evaluación es un 503 sin detalle", async () => {
    const { deps } = dependencies({
      requestEvaluation: async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.1:5432");
      },
    });
    const response = await handleSweepEndRequest(post(), deps);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("10.0.0.1");
  });
});
