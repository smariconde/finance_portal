import { describe, expect, it } from "vitest";

import { createInMemoryListingStore } from "../infrastructure/in-memory-listing-store";
import { PRICE_CUTS_TWICE } from "../infrastructure/synthetic-listings";
import { parseListingCapture } from "./listing-capture";
import {
  portalRemovalSchema,
  type PortalRemoval,
} from "./listing-removal-contract";

const captures = PRICE_CUTS_TWICE.captures.map((raw) => {
  const parsed = parseListingCapture(raw);
  if (!parsed.ok) throw new Error("fixture capture must parse");
  return parsed.capture;
});
const last = captures.at(-1)!;
const ref = { source: last.source, externalId: last.externalId };
const after = (minutes: number) =>
  new Date(Date.parse(last.capturedAt) + minutes * 60_000).toISOString();
// El contrato de bajas de hoy sólo sabe de la evidencia del portal.
const removal = (minutes: number): PortalRemoval => ({
  source: last.source,
  canonicalUrl: last.canonicalUrl,
  evidence: "portal_not_found",
  observedAt: after(minutes),
});

async function stored() {
  const store = createInMemoryListingStore();
  for (const capture of captures) await store.applyCapture(capture, after(0));
  const latest = async () =>
    (await store.readListing(ref.source, ref.externalId))!.revisions.at(-1)!;
  return { store, latest };
}

describe("listing-removal-1.0.0", () => {
  it("la baja del portal conserva los hechos, es idempotente y se deshace al verlo otra vez", async () => {
    const { store, latest } = await stored();
    const before = await latest();
    expect(await store.applyRemoval(removal(10), after(10))).toBe("removed");
    expect(await latest()).toMatchObject({
      revision: before.revision + 1,
      status: "removed",
      removalEvidence: "portal_not_found",
      facts: before.facts,
      contentHash: before.contentHash,
    });
    expect(await store.applyRemoval(removal(20), after(20))).toBe(
      "already_removed",
    );
    expect(
      await store.applyCapture({ ...last, capturedAt: after(30) }, after(30)),
    ).toBe("revision");
    expect(await latest()).toMatchObject({
      status: "active",
      removalEvidence: null,
    });
  });

  it("un avistaje posterior gana aunque no haya dejado revisión", async () => {
    const { store, latest } = await stored();
    expect(
      await store.applyCapture({ ...last, capturedAt: after(30) }, after(30)),
    ).toBe("seen");
    expect(await store.applyRemoval(removal(10), after(40))).toBe(
      "out_of_order",
    );
    expect((await latest()).status).toBe("active");
  });

  it("una captura vieja de la cola no revive un aviso dado de baja", async () => {
    const { store, latest } = await stored();
    await store.recordOwnerStatus({
      listing: ref,
      status: "removed",
      decidedAt: after(60),
    });
    expect(
      await store.applyCapture({ ...last, capturedAt: after(30) }, after(70)),
    ).toBe("out_of_order");
    expect((await latest()).status).toBe("removed");
  });

  it("el owner lo da de baja y lo deshace, cada uno una revisión", async () => {
    const { store, latest } = await stored();
    const set = (status: "removed" | "active", minutes: number) =>
      store.recordOwnerStatus({
        listing: ref,
        status,
        decidedAt: after(minutes),
      });
    expect(await set("active", 5)).toBe("unchanged");
    expect(await set("removed", 10)).toBe("recorded");
    expect(await latest()).toMatchObject({
      status: "removed",
      removalEvidence: "owner_declared",
    });
    expect(await set("removed", 11)).toBe("unchanged");
    expect(await set("active", 12)).toBe("recorded");
    expect(await latest()).toMatchObject({
      status: "active",
      removalEvidence: null,
    });
    expect(
      await store.recordOwnerStatus({
        listing: { ...ref, externalId: "otro" },
        status: "removed",
        decidedAt: after(13),
      }),
    ).toBe("unknown_listing");
  });

  it("una URL que no es de ningún aviso no hace nada; una ajena al portal no entra", async () => {
    const { store } = await stored();
    expect(
      await store.applyRemoval(
        { ...removal(10), canonicalUrl: `${last.canonicalUrl}-otro` },
        after(10),
      ),
    ).toBe("unknown_listing");
    for (const canonicalUrl of [
      "https://evil.example/listings/x",
      `${last.canonicalUrl}?x=1`,
      `${last.canonicalUrl}#x`,
      "http://www.remax.com.ar/listings/x",
      "no es una url",
    ])
      expect(
        portalRemovalSchema.safeParse({ ...removal(1), canonicalUrl }).success,
        canonicalUrl,
      ).toBe(false);
    expect(
      portalRemovalSchema.safeParse({
        ...removal(1),
        evidence: "owner_declared",
      }).success,
    ).toBe(false);
    expect(portalRemovalSchema.safeParse(removal(1)).success).toBe(true);
  });
});
