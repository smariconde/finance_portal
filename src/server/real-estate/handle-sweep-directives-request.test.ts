import { describe, expect, it, vi } from "vitest";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import type { SourceRequestVerdict } from "@/modules/ingestion/domain/source-budget";
import { parseMcpAccessToken } from "@/modules/owner-mcp/domain/mcp-access-token";
import { CAPTURE_EXTENSION_ORIGIN } from "@/modules/real-estate/domain/capture-request";
import {
  SWEEP_DIRECTIVES_VERSION,
  type SweepDirectives,
} from "@/modules/real-estate/domain/sweep-directives-contract";

import {
  handleSweepDirectivesRequest,
  type SweepDirectivesRequestDependencies,
} from "./handle-sweep-directives-request";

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
  "https://finance-portal-flame.vercel.app/api/inmuebles/barrido";

function dependencies(
  overrides: Partial<SweepDirectivesRequestDependencies> = {},
) {
  const logs: unknown[] = [];
  const directives = vi.fn(async (): Promise<SweepDirectives> => ({
    contract: SWEEP_DIRECTIVES_VERSION,
    source: "remax-ar",
    visits: [
      {
        url: "https://www.remax.com.ar/listings/casa",
        reason: "portfolio",
      },
    ],
  }));
  const consume = vi.fn(async (): Promise<SourceRequestVerdict> => ({
    status: "allowed",
    used: 1,
    remaining: 299,
  }));
  const deps: SweepDirectivesRequestDependencies = {
    health: PERSONAL,
    tokenDigest: DIGEST,
    budget: { consume },
    directives,
    requestId: "req-1",
    clock: () => "2026-12-01T13:00:00.000Z",
    log: (entry) => logs.push(entry),
    ...overrides,
  };
  return { deps, logs, directives, consume };
}

function get(
  query = "?source=remax-ar",
  headers: Record<string, string> = {},
  method = "GET",
): Request {
  return new Request(`${ENDPOINT}${query}`, {
    method,
    headers: {
      origin: CAPTURE_EXTENSION_ORIGIN,
      authorization: `Bearer ${TOKEN}`,
      ...headers,
    },
  });
}

describe("GET /api/inmuebles/barrido", () => {
  it("con las puertas abiertas devuelve los pedidos y cuenta el pedido en el tope", async () => {
    const { deps, directives, consume, logs } = dependencies();
    const response = await handleSweepDirectivesRequest(get(), deps);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      contract: SWEEP_DIRECTIVES_VERSION,
      visits: [{ reason: "portfolio" }],
    });
    expect(directives).toHaveBeenCalledWith("remax-ar");
    expect(consume).toHaveBeenCalledWith(
      "inmuebles-captura",
      "2026-12-01T13:00:00.000Z",
    );
    expect(logs).toEqual([
      expect.objectContaining({ status: 200, outcome: "served", visits: 1 }),
    ]);
  });

  it("Chrome no manda Origin en el GET de la extensión: sin Origin pasa con el token", async () => {
    const { deps, directives } = dependencies();
    const request = new Request(`${ENDPOINT}?source=remax-ar`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect((await handleSweepDirectivesRequest(request, deps)).status).toBe(
      200,
    );
    expect(directives).toHaveBeenCalledWith("remax-ar");
    const anonymous = new Request(`${ENDPOINT}?source=remax-ar`);
    expect(
      (await handleSweepDirectivesRequest(anonymous, dependencies().deps))
        .status,
    ).toBe(401);
  });

  it("rechaza sin abrir la base: método, modo, origen, token, fuente y kill switch", async () => {
    const cases: [
      Request,
      Partial<SweepDirectivesRequestDependencies>,
      number,
    ][] = [
      [get("?source=remax-ar", {}, "POST"), {}, 405],
      [get(), { health: getConfigHealth({ APP_MODE: "locked" }) }, 404],
      [get(), { tokenDigest: null }, 404],
      [get("?source=remax-ar", { origin: "https://evil.example" }), {}, 403],
      [get("?source=remax-ar", { authorization: "Bearer nope" }), {}, 401],
      [get("?source=otro"), {}, 400],
      [get("?source=remax-ar&extra=1"), {}, 400],
      [
        get(),
        {
          budget: {
            consume: async (): Promise<SourceRequestVerdict> => ({
              status: "source_disabled",
              reason: "owner",
            }),
          },
        },
        503,
      ],
    ];
    for (const [request, overrides, status] of cases) {
      const { deps, directives } = dependencies(overrides);
      const response = await handleSweepDirectivesRequest(request, deps);
      expect(response.status).toBe(status);
      expect(directives).not.toHaveBeenCalled();
    }
  });

  it("una lectura que falla es 503 sin detalles", async () => {
    const { deps } = dependencies({
      directives: async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.1:5432");
      },
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleSweepDirectivesRequest(get(), deps);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("5432");
    spy.mockRestore();
  });
});
