"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CORDOBA_BASEMAP } from "@/modules/real-estate/domain/cordoba-basemap";
import type { BandZone } from "@/modules/real-estate/domain/opportunity-ranking";

/** Un punto ya formateado por el servidor: el cliente no conoce reglas. */
export type MapViewPoint = {
  readonly key: string;
  readonly href: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly drawn: "exact" | "block";
  readonly zone: BandZone | null;
  readonly followed: boolean;
  readonly title: string;
  readonly lines: readonly string[];
};

type Theme = "light" | "dark";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

type Palette = {
  readonly zones: Readonly<Record<BandZone | "none", string>>;
  readonly ring: string;
  readonly halo: string;
};

/** Un color CSS cualquiera (`oklch`, `var(--…)`) a `rgb()` leyendo un píxel. */
function resolveColor(
  css: string,
  element: HTMLElement,
): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.color = css;
  element.appendChild(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.fillStyle = computed;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

function mix(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  weight: number,
): string {
  const channel = (index: number) =>
    Math.round(a[index] * weight + b[index] * (1 - weight));
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

/**
 * Un solo tono (`chart-1`) por el lugar en la banda: más fuerte cuanto más
 * abajo pide. Es una escala ordinal, no un juicio: ningún color dice
 * «barato». Sin banda, el gris de los textos secundarios.
 */
function paletteOf(element: HTMLElement): Palette {
  const accent = resolveColor("var(--chart-1)", element);
  const ground = resolveColor("var(--background)", element);
  const muted = resolveColor("var(--muted-foreground)", element);
  const foreground = resolveColor("var(--foreground)", element);
  return {
    zones: {
      below_p25: mix(accent, ground, 1),
      p25_p50: mix(accent, ground, 0.78),
      p50_p75: mix(accent, ground, 0.58),
      above_p75: mix(accent, ground, 0.42),
      none: mix(muted, ground, 0.8),
    },
    ring: mix(foreground, ground, 1),
    halo: mix(ground, ground, 1),
  };
}

function currentTheme(): Theme {
  const declared = document.documentElement.dataset.theme;
  if (declared === "light" || declared === "dark") return declared;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let protocolReady: Promise<void> | null = null;

/** El worker propio y el protocolo `pmtiles://`, una vez por página. */
function prepareMapLibre(
  maplibre: typeof import("maplibre-gl"),
): Promise<void> {
  protocolReady ??= import("pmtiles").then(({ Protocol }) => {
    maplibre.setWorkerUrl(
      new URL(CORDOBA_BASEMAP.worker, window.location.origin).href,
    );
    maplibre.addProtocol("pmtiles", new Protocol().tile);
  });
  return protocolReady;
}

async function styleFor(
  theme: Theme,
  points: readonly MapViewPoint[],
  palette: Palette,
): Promise<import("maplibre-gl").StyleSpecification> {
  const { layers, namedFlavor } = await import("@protomaps/basemaps");
  const flavor = namedFlavor(theme === "dark" ? "dark" : "grayscale");
  // Sin sprites: las capas con íconos (flechas, escudos, POIs) se quitan.
  const basemap = layers(
    "protomaps",
    { ...flavor, pois: undefined },
    {
      lang: "es",
    },
  ).filter(
    (layer) =>
      !("layout" in layer && layer.layout && "icon-image" in layer.layout),
  );
  const zoneColor = [
    "match",
    ["get", "zone"],
    "below_p25",
    palette.zones.below_p25,
    "p25_p50",
    palette.zones.p25_p50,
    "p50_p75",
    palette.zones.p50_p75,
    "above_p75",
    palette.zones.above_p75,
    palette.zones.none,
  ] as const;
  const { attribution } = CORDOBA_BASEMAP;
  return {
    version: 8,
    glyphs: new URL(CORDOBA_BASEMAP.glyphs, window.location.origin).href
      .replace(/%7B/gu, "{")
      .replace(/%7D/gu, "}"),
    sources: {
      protomaps: {
        type: "vector",
        url: `pmtiles://${new URL(CORDOBA_BASEMAP.path, window.location.origin).href}`,
        attribution: `<a href="${attribution.href}">${attribution.label}</a> · <a href="${attribution.viaHref}">${attribution.via}</a>`,
      },
      listings: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: points.map((point) => ({
            type: "Feature",
            id: point.key,
            properties: {
              key: point.key,
              zone: point.zone ?? "none",
              drawn: point.drawn,
              followed: point.followed,
            },
            geometry: {
              type: "Point",
              coordinates: [point.longitude, point.latitude],
            },
          })),
        },
      },
    },
    layers: [
      ...basemap,
      {
        id: "listings-followed",
        type: "circle",
        source: "listings",
        filter: ["==", ["get", "followed"], true],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 7, 16, 12],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": palette.ring,
          "circle-stroke-width": 1.5,
        },
      },
      {
        id: "listings",
        type: "circle",
        source: "listings",
        paint: {
          // Debajo del p25 también más grande: el tono solo no alcanza en oscuro.
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            ["case", ["==", ["get", "zone"], "below_p25"], 4.5, 3.5],
            16,
            ["case", ["==", ["get", "zone"], "below_p25"], 9, 7],
          ],
          // La cuadra se dibuja hueca: el punto no es la casa.
          "circle-color": [
            "case",
            ["==", ["get", "drawn"], "block"],
            palette.halo,
            zoneColor,
          ],
          "circle-stroke-color": [
            "case",
            ["==", ["get", "drawn"], "block"],
            zoneColor,
            palette.halo,
          ],
          "circle-stroke-width": [
            "case",
            ["==", ["get", "drawn"], "block"],
            2,
            1,
          ],
        },
      },
      {
        id: "listings-selected",
        type: "circle",
        source: "listings",
        filter: ["==", ["get", "key"], ""],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            10,
            16,
            16,
          ],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": palette.ring,
          "circle-stroke-width": 2.5,
        },
      },
    ],
  } as import("maplibre-gl").StyleSpecification;
}

type MapState = "loading" | "ready" | "failed";

/**
 * El mapa de los avisos (`F13-10`): MapLibre sobre el extracto propio de
 * Córdoba. Un clic o la tabla equivalente eligen un aviso y su resumen
 * aparece al lado con el enlace a la ficha.
 */
export function ListingMapView({
  points,
  bounds,
}: {
  readonly points: readonly MapViewPoint[];
  readonly bounds: readonly [number, number, number, number] | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [state, setState] = useState<MapState>("loading");
  const [selected, setSelected] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);

  // El tema del sitio: atributo declarado o preferencia del sistema.
  useEffect(() => {
    const update = () => setTheme(currentTheme());
    update();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", update);
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      media.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = container.current;
    if (element === null || theme === null) return;
    let cancelled = false;
    let map: import("maplibre-gl").Map | null = null;
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        await prepareMapLibre(maplibre);
        const style = await styleFor(theme, points, paletteOf(element));
        if (cancelled) return;
        const [west, south, east, north] = bounds ?? CORDOBA_BASEMAP.bounds;
        map = new maplibre.Map({
          container: element,
          style,
          bounds: [
            [west, south],
            [east, north],
          ],
          fitBoundsOptions: { padding: 32, maxZoom: 15 },
          maxBounds: [
            [
              CORDOBA_BASEMAP.bounds[0] - 0.05,
              CORDOBA_BASEMAP.bounds[1] - 0.05,
            ],
            [
              CORDOBA_BASEMAP.bounds[2] + 0.05,
              CORDOBA_BASEMAP.bounds[3] + 0.05,
            ],
          ],
          minZoom: 10,
          maxZoom: 18,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText":
              "Usá Ctrl + rueda para acercar el mapa",
            "CooperativeGesturesHandler.MacHelpText":
              "Usá ⌘ + rueda para acercar el mapa",
            "CooperativeGesturesHandler.MobileHelpText":
              "Usá dos dedos para mover el mapa",
            "NavigationControl.ZoomIn": "Acercar",
            "NavigationControl.ZoomOut": "Alejar",
            "NavigationControl.ResetBearing": "Volver al norte",
            "AttributionControl.ToggleAttribution": "Atribución del mapa",
            "Map.Title": "Mapa",
          },
        });
        map.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        map.on("load", () => {
          if (!cancelled) setState("ready");
        });
        map.on("error", (event) => {
          // Una tesela faltante no tumba el mapa; sólo el estilo o la fuente.
          if (!cancelled && !map?.loaded()) {
            console.error(
              "map error",
              event.error instanceof Error ? event.error.name : "unknown",
            );
            setState("failed");
          }
        });
        map.on("click", "listings", (event) => {
          const key = event.features?.[0]?.properties?.key;
          if (typeof key === "string") setSelected(key);
        });
        map.on("mouseenter", "listings", () => {
          map!.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "listings", () => {
          map!.getCanvas().style.cursor = "";
        });
        mapRef.current = map;
      } catch (error) {
        console.error(
          "map load failed",
          error instanceof Error ? error.name : typeof error,
        );
        if (!cancelled) setState("failed");
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      setState("loading");
    };
  }, [theme, points, bounds]);

  // El aviso elegido: anillo en el mapa y la cámara hasta él.
  useEffect(() => {
    const map = mapRef.current;
    if (map === null || state !== "ready") return;
    map.setFilter("listings-selected", ["==", ["get", "key"], selected ?? ""]);
    const point = points.find((candidate) => candidate.key === selected);
    if (point === undefined) return;
    const target = {
      center: [point.longitude, point.latitude] as [number, number],
      zoom: Math.max(map.getZoom(), 15),
    };
    if (prefersReducedMotion()) map.jumpTo(target);
    else map.easeTo({ ...target, duration: 600 });
  }, [selected, state, points]);

  const chosen = points.find((point) => point.key === selected) ?? null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="relative">
        <div
          ref={container}
          role="region"
          aria-label="Mapa de los avisos. La tabla equivalente está debajo."
          className="h-[26rem] w-full overflow-hidden rounded-lg border bg-muted lg:h-[36rem]"
        />
        {state !== "ready" ? (
          <p
            role="status"
            className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground"
          >
            {state === "loading"
              ? "Cargando el mapa…"
              : "El mapa no cargó. La tabla de abajo tiene los mismos avisos."}
          </p>
        ) : null}
      </div>
      <aside
        aria-label="Aviso elegido"
        aria-live="polite"
        className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm"
      >
        {chosen === null ? (
          <MapSummary points={points} />
        ) : (
          <>
            <p className="font-medium">{chosen.title}</p>
            <ul className="flex flex-col gap-1 text-muted-foreground">
              {chosen.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Link
                href={chosen.href as Route}
                className={buttonVariants({ size: "sm" })}
              >
                Abrir la ficha
              </Link>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Soltar
              </button>
            </div>
          </>
        )}
      </aside>
      <details className="group rounded-lg border lg:col-span-2">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
          Tabla equivalente ({integer.format(points.length)} avisos)
        </summary>
        <div className="overflow-x-auto border-t">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Los avisos del mapa, con lo mismo que muestra cada punto
            </caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  Aviso
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Detalle
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr
                  key={point.key}
                  className={cn(
                    "border-t align-top",
                    point.key === selected && "bg-accent",
                  )}
                >
                  <td className="px-4 py-2">
                    <Link
                      href={point.href as Route}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {point.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {point.lines.join(" · ")}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      aria-pressed={point.key === selected}
                      onClick={() => {
                        setSelected(point.key);
                        container.current?.scrollIntoView({
                          behavior: prefersReducedMotion() ? "auto" : "smooth",
                          block: "center",
                        });
                      }}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      En el mapa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

const ZONE_SUMMARY: readonly (readonly [BandZone | null, string])[] = [
  ["below_p25", "Debajo del p25"],
  ["p25_p50", "p25–p50"],
  ["p50_p75", "p50–p75"],
  ["above_p75", "Arriba del p75"],
  [null, "Sin banda"],
];

/** Sin aviso elegido: cuántos puntos hay por zona y por precisión. */
function MapSummary({ points }: { readonly points: readonly MapViewPoint[] }) {
  const exact = points.filter((point) => point.drawn === "exact").length;
  const followed = points.filter((point) => point.followed).length;
  return (
    <>
      <p className="text-muted-foreground">
        Elegí un punto o una fila de la tabla.
      </p>
      <dl className="numeric grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        {ZONE_SUMMARY.map(([zone, label]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right">
              {integer.format(
                points.filter((point) => point.zone === zone).length,
              )}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="numeric grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t pt-3">
        <dt className="text-muted-foreground">Ubican la casa</dt>
        <dd className="text-right">{integer.format(exact)}</dd>
        <dt className="text-muted-foreground">Sólo la cuadra</dt>
        <dd className="text-right">{integer.format(points.length - exact)}</dd>
        <dt className="text-muted-foreground">En tu cartera</dt>
        <dd className="text-right">{integer.format(followed)}</dd>
      </dl>
    </>
  );
}

/** La leyenda: tono por lugar en la banda, forma por precisión. */
export function MapLegend() {
  const swatch = "inline-block size-3 rounded-full";
  return (
    <ul
      aria-label="Leyenda del mapa"
      className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground"
    >
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(swatch, "size-3.5 bg-chart-1")}
        />
        Debajo del p25
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className={cn(swatch, "bg-chart-1/78")} />
        p25–p50
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className={cn(swatch, "bg-chart-1/58")} />
        p50–p75
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className={cn(swatch, "bg-chart-1/42")} />
        Arriba del p75
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(swatch, "bg-muted-foreground/80")}
        />
        Sin banda
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(swatch, "border-2 border-chart-1 bg-background")}
        />
        Hueco: la cuadra, no la casa
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(swatch, "size-4 border-[1.5px] border-foreground")}
        />
        Anillo: en tu cartera
      </li>
    </ul>
  );
}
