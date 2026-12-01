/**
 * El mapa base de Córdoba (`cordoba-basemap-1.0.0`, `F13-10`, ADR 0089): un
 * extracto PMTiles del build diario de Protomaps (OpenStreetMap, ODbL),
 * recortado a la capital hasta el zoom 14 y servido como archivo propio desde
 * `public/maps/`. El navegador lo lee por rangos HTTP del mismo origen: no hay
 * proveedor de teselas, ni salida a la red, ni cambio en la CSP.
 *
 * Las tipografías (Noto Sans, SIL OFL) también son archivos propios; el
 * estilo no usa sprites, así que las capas con íconos se quitan.
 *
 * Regenerarlo es un comando a mano (runbook `inmuebles-captura.md`); el hash
 * de abajo lo fija, y un test lo recalcula.
 */
export const CORDOBA_BASEMAP = {
  version: "cordoba-basemap-1.0.0",
  path: "/maps/cordoba.pmtiles",
  file: "public/maps/cordoba.pmtiles",
  sha256: "5ddcdef7b5bc55e4681053e9d534468d7c5546f0001d9896d37450193e64e846",
  bytes: 2_997_375,
  /** El build de Protomaps del que salió el extracto. */
  build: "20261130",
  /** `[oeste, sur, este, norte]`. */
  bounds: [-64.33, -31.54, -64.04, -31.29],
  maxZoom: 14,
  glyphs: "/maps/fonts/{fontstack}/{range}.pbf",
  worker: "/maps/maplibre-gl-worker.mjs",
  attribution: {
    label: "© OpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
    via: "Protomaps",
    viaHref: "https://protomaps.com",
  },
} as const;
