import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CORDOBA_BASEMAP } from "./cordoba-basemap";

describe("cordoba-basemap-1.0.0", () => {
  it("el extracto es el declarado: hash, tamaño, zoom y recorte", () => {
    const bytes = readFileSync(CORDOBA_BASEMAP.file);
    expect(bytes.length).toBe(CORDOBA_BASEMAP.bytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      CORDOBA_BASEMAP.sha256,
    );
    // Cabecera PMTiles v3: zooms en 100–101, límites en grados × 10⁷.
    expect(bytes.subarray(0, 7).toString("latin1")).toBe("PMTiles");
    expect(bytes[7]).toBe(3);
    expect(bytes[101]).toBe(CORDOBA_BASEMAP.maxZoom);
    expect(
      [102, 106, 110, 114].map((offset) => bytes.readInt32LE(offset) / 1e7),
    ).toEqual(CORDOBA_BASEMAP.bounds);
  });

  it("el worker servido es el de la versión instalada de MapLibre, byte a byte", () => {
    // Si falla tras actualizar maplibre-gl: copiar
    // node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs a public/maps/.
    expect(readFileSync(`public${CORDOBA_BASEMAP.worker}`)).toEqual(
      readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"),
    );
  });

  it("cada tipografía del estilo tiene sus rangos latinos y la licencia", () => {
    expect(existsSync("public/maps/fonts/OFL.txt")).toBe(true);
    for (const font of [
      "Noto Sans Regular",
      "Noto Sans Medium",
      "Noto Sans Italic",
    ])
      expect(readdirSync(`public/maps/fonts/${font}`).sort()).toEqual([
        "0-255.pbf",
        "256-511.pbf",
        "8192-8447.pbf",
      ]);
  });
});
