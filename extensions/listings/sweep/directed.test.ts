import { describe, expect, it, vi } from "vitest";

import { SWEEP_DIRECTIVES_VERSION } from "../../../src/modules/real-estate/domain/sweep-directives-contract";
import { fetchDirectedVisits } from "./directed";

const SETTINGS = {
  endpointBase: "https://finance-portal-flame.vercel.app/",
  captureToken: "token",
  vercelBypass: "bypass",
};

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("listing-sweep-directives-1.0.0 · cliente", () => {
  it("pide con el token y el bypass, sin cookies, y devuelve las URLs", async () => {
    const fetchFn = respond(200, {
      contract: SWEEP_DIRECTIVES_VERSION,
      source: "remax-ar",
      visits: [
        { url: "https://www.remax.com.ar/listings/casa", reason: "portfolio" },
      ],
    });
    expect(await fetchDirectedVisits(fetchFn, SETTINGS, "remax-ar")).toEqual({
      kind: "served",
      urls: ["https://www.remax.com.ar/listings/casa"],
    });
    const [input, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(input).toBe(
      "https://finance-portal-flame.vercel.app/api/inmuebles/barrido?source=remax-ar",
    );
    expect(init).toMatchObject({
      method: "GET",
      credentials: "omit",
      redirect: "error",
      headers: {
        Authorization: "Bearer token",
        "x-vercel-protection-bypass": "bypass",
      },
    });
  });

  it("nunca lanza: sin configurar, caído, otro estado o una respuesta rara", async () => {
    expect(
      await fetchDirectedVisits(respond(200, {}), null, "remax-ar"),
    ).toEqual({ kind: "unavailable", reason: "not_configured" });
    expect(
      await fetchDirectedVisits(
        vi.fn(async () => {
          throw new TypeError("offline");
        }),
        SETTINGS,
        "remax-ar",
      ),
    ).toEqual({ kind: "unavailable", reason: "network_error" });
    expect(
      await fetchDirectedVisits(respond(404, {}), SETTINGS, "remax-ar"),
    ).toEqual({ kind: "unavailable", reason: "status_404" });
    expect(
      await fetchDirectedVisits(
        respond(200, {
          contract: SWEEP_DIRECTIVES_VERSION,
          source: "zonaprop",
          visits: [],
        }),
        SETTINGS,
        "remax-ar",
      ),
    ).toEqual({ kind: "unavailable", reason: "response_invalid" });
  });
});
