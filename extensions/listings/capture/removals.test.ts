import { describe, expect, it, vi } from "vitest";

import { REMOVAL_REQUEST_VERSION } from "../../../src/modules/real-estate/domain/listing-removal-contract";

import {
  MAX_QUEUED_REMOVALS,
  enqueueRemoval,
  sendRemovals,
  settleRemovals,
} from "./removals";

const removal = (id: number, observedAt = "2026-12-08T20:00:00.000Z") => ({
  source: "remax-ar" as const,
  canonicalUrl: `https://www.remax.com.ar/listings/aviso-${id}`,
  evidence: "portal_not_found" as const,
  observedAt,
});
const SETTINGS = {
  endpointBase: "https://finance-portal-flame.vercel.app/",
  captureToken: "token",
  vercelBypass: "",
};

describe("cola de bajas (F13-33)", () => {
  it("una ficha caída queda una vez, la última; una más nueva sobrevive al envío", () => {
    const first = removal(1);
    const later = removal(1, "2026-12-08T21:00:00.000Z");
    const queue = enqueueRemoval(enqueueRemoval([first], removal(2)), later);
    expect(queue).toEqual([removal(2), later]);
    expect(settleRemovals(queue, [first, removal(2)])).toEqual([later]);

    let full: ReturnType<typeof enqueueRemoval> = [];
    for (let id = 0; id < MAX_QUEUED_REMOVALS + 2; id += 1)
      full = enqueueRemoval(full, removal(id));
    expect(full).toHaveLength(MAX_QUEUED_REMOVALS);
    expect(full[0]).toEqual(removal(2));
  });

  it("manda el contrato de bajas y nombra lo que falla", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({
        contract: REMOVAL_REQUEST_VERSION,
        results: [{ outcome: "removed" }],
      }),
    );
    expect(await sendRemovals(fetchFn, SETTINGS, [removal(1)])).toEqual({
      kind: "settled",
    });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      contract: REMOVAL_REQUEST_VERSION,
      removals: [removal(1)],
    });
    expect(await sendRemovals(fetchFn, null, [removal(1)])).toEqual({
      kind: "failed",
      failure: "not_configured",
    });
    expect(
      await sendRemovals(
        async () => new Response("", { status: 400 }),
        SETTINGS,
        [removal(1)],
      ),
    ).toEqual({ kind: "batch_rejected" });
    expect(
      await sendRemovals(fetchFn, SETTINGS, [removal(1), removal(2)]),
    ).toEqual({ kind: "failed", failure: "response_invalid" });
  });
});
