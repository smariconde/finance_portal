import { describe, expect, it } from "vitest";

import { displayBarrioName } from "./barrio-neighbors";

describe("displayBarrioName", () => {
  it("capitaliza cada palabra y deja los números romanos en mayúsculas", () => {
    expect(displayBarrioName("GENERAL PAZ")).toBe("General Paz");
    expect(displayBarrioName("MANANTIALES II")).toBe("Manantiales II");
    expect(displayBarrioName("VILLA CABRERA")).toBe("Villa Cabrera");
    expect(displayBarrioName("ALTO ALBERDI (ANEXO)")).toBe(
      "Alto Alberdi (Anexo)",
    );
    expect(displayBarrioName("ARGÜELLO")).toBe("Argüello");
  });
});

describe("loadBarrioNeighbors", () => {
  it("no baja los polígonos de una release cuyos vecinos ya calculó", async () => {
    const { loadBarrioNeighbors } = await import("./barrio-neighbors");
    let layerReads = 0;
    const store = {
      readLayerHead: async () => ({
        release: { releaseId: "release-a", observedAt: "2026-12-01T00:00:00Z" },
        checkedAt: "2026-12-01T00:00:00Z",
      }),
      readLayer: async () => {
        layerReads += 1;
        return {
          checkedAt: "2026-12-01T00:00:00Z",
          release: {
            releaseId: "release-a",
            observedAt: "2026-12-01T00:00:00Z",
            features: [],
          },
        };
      },
    } as unknown as Parameters<typeof loadBarrioNeighbors>[0];

    await loadBarrioNeighbors(store);
    await loadBarrioNeighbors(store);
    expect(layerReads).toBe(1);
  });

  it("sin release no lee la capa", async () => {
    const { loadBarrioNeighbors } = await import("./barrio-neighbors");
    let layerReads = 0;
    const store = {
      readLayerHead: async () => ({ release: null, checkedAt: null }),
      readLayer: async () => {
        layerReads += 1;
        return { release: null, checkedAt: null };
      },
    } as unknown as Parameters<typeof loadBarrioNeighbors>[0];

    expect((await loadBarrioNeighbors(store)).size).toBe(0);
    expect(layerReads).toBe(0);
  });
});
