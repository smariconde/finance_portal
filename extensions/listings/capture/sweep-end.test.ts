import { describe, expect, it, vi } from "vitest";

import type { CaptureSettings } from "./queue";
import { notifySweepEnd } from "./sweep-end";

const SETTINGS: CaptureSettings = {
  endpointBase: "https://finance-portal-flame.vercel.app/",
  captureToken: "token-sintetico",
  vercelBypass: "bypass-sintetico",
};

describe("notifySweepEnd (F15-04)", () => {
  it("manda un POST sin cuerpo con el token y el bypass al endpoint de evaluación", async () => {
    const fetchFn = vi.fn(
      async () => new Response('{"state":"running"}', { status: 202 }),
    );
    expect(await notifySweepEnd(fetchFn, SETTINGS)).toEqual({
      kind: "accepted",
    });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://finance-portal-flame.vercel.app/api/inmuebles/evaluacion",
    );
    expect(init).toMatchObject({
      method: "POST",
      credentials: "omit",
      redirect: "error",
      headers: {
        Authorization: "Bearer token-sintetico",
        "x-vercel-protection-bypass": "bypass-sintetico",
      },
    });
    expect(init.body).toBeUndefined();
  });

  it("sin configurar, con otro origen, sin red o con otro estado, queda pendiente", async () => {
    const never = vi.fn();
    expect(await notifySweepEnd(never, null)).toEqual({
      kind: "failed",
      reason: "not_configured",
    });
    expect(
      await notifySweepEnd(never, {
        ...SETTINGS,
        endpointBase: "https://example.com/",
      }),
    ).toEqual({ kind: "failed", reason: "not_configured" });
    expect(never).not.toHaveBeenCalled();
    expect(
      await notifySweepEnd(async () => {
        throw new TypeError("offline");
      }, SETTINGS),
    ).toEqual({ kind: "failed", reason: "network_error" });
    expect(
      await notifySweepEnd(
        async () => new Response("", { status: 429 }),
        SETTINGS,
      ),
    ).toEqual({ kind: "failed", reason: "status_429" });
  });
});
