"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Segmented } from "@/app/_components/segmented";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CORDOBA_BASEMAP } from "@/modules/real-estate/domain/cordoba-basemap";
import type {
  ListingVerdict,
  Verdict,
} from "@/modules/real-estate/domain/best-use-verdict";
import { labelPointOf } from "@/modules/real-estate/domain/label-point";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";

import {
  BARRIO_LAYERS,
  BARRIO_STEP_WEIGHTS,
  BarrioPanel,
  BarrioRamp,
  BarrioTable,
  barrioStanding,
  rankedCount,
  type BarrioLayerKind,
  type MapBarrio,
} from "./barrio-layer";
import { PortalMarks } from "./portal-marks";

/** Un punto ya formateado por el servidor: el cliente no conoce reglas. */
export type MapViewPoint = {
  readonly key: string;
  readonly href: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly drawn: "exact" | "block";
  readonly verdict: ListingVerdict;
  readonly followed: boolean;
  readonly title: string;
  readonly lines: readonly string[];
  readonly portals: readonly RealEstatePortal[];
  readonly barrio: string | null;
};

type Theme = "light" | "dark";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

type Palette = {
  readonly verdicts: Readonly<Record<Verdict, string>>;
  readonly ring: string;
  readonly halo: string;
  /** El suelo del mapa y sus calles, de nuestro tema y no del mapa base. */
  readonly land: string;
  readonly landUse: string;
  readonly street: string;
  readonly casing: string;
  readonly label: string;
  readonly quietLabel: string;
  readonly water: string;
  /** Del barrio más barato al más caro. */
  readonly steps: readonly string[];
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
 * El color del veredicto, el mismo de las tarjetas: verde lo que pasa, ámbar lo
 * que se negocia, gris el resto. El tamaño lo repite: el color no es lo único
 * que lo dice.
 */
function paletteOf(element: HTMLElement, theme: Theme): Palette {
  const dark = theme === "dark";
  const ground = resolveColor("var(--background)", element);
  const muted = resolveColor("var(--muted-foreground)", element);
  const token = (name: string, weight = 1) =>
    mix(resolveColor(`var(--${name})`, element), ground, weight);
  return {
    verdicts: {
      passes: token("positive-fill"),
      almost: token("warning-fill"),
      no: mix(muted, ground, 0.7),
      none: mix(muted, ground, 0.4),
    },
    ring: token("foreground"),
    halo: mix(ground, ground, 1),
    land: mix(muted, ground, 0.12),
    landUse: mix(muted, ground, 0.17),
    street: mix(muted, ground, dark ? 0.3 : 0),
    casing: mix(muted, ground, dark ? 0 : 0.35),
    label: token("foreground"),
    quietLabel: mix(resolveColor("var(--foreground)", element), muted, 0.5),
    water: mix(muted, ground, 0.3),
    steps: BARRIO_STEP_WEIGHTS.map((weight) => token("chart-1", weight)),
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

/** Los barrios como polígonos, con el tono de cada capa en sus propiedades. */
function barrioFeatures(barrios: readonly MapBarrio[]) {
  return {
    type: "FeatureCollection",
    features: barrios.map((barrio) => ({
      type: "Feature",
      properties: {
        key: barrio.key,
        ...Object.fromEntries(
          Object.entries(barrio.values).map(([kind, value]) => [
            kind,
            value.step,
          ]),
        ),
      },
      geometry: { type: "MultiPolygon", coordinates: barrio.geometry },
    })),
  };
}

/**
 * Un nombre por barrio, el de nuestra capa. En cursiva va el que se estima por
 * los barrios de al lado: una trama sobre el color se confunde con las calles.
 */
function barrioLabels(barrios: readonly MapBarrio[]) {
  const widest = new Map<
    string,
    { barrio: MapBarrio; width: number; point: readonly [number, number] }
  >();
  for (const barrio of barrios) {
    const label = labelPointOf(barrio.geometry);
    if (label !== null && label.width > (widest.get(barrio.key)?.width ?? 0))
      widest.set(barrio.key, { barrio, ...label });
  }
  return {
    type: "FeatureCollection",
    features: [...widest.values()].map(({ barrio, width, point }) => ({
      type: "Feature",
      properties: {
        name: barrio.name,
        order: -width,
        ...Object.fromEntries(
          Object.entries(barrio.values).map(([kind, value]) => [
            `${kind}_borrowed`,
            value.borrowed,
          ]),
        ),
      },
      geometry: { type: "Point", coordinates: point },
    })),
  };
}

async function styleFor(
  theme: Theme,
  points: readonly MapViewPoint[],
  barrios: readonly MapBarrio[],
  palette: Palette,
): Promise<import("maplibre-gl").StyleSpecification> {
  const { layers, namedFlavor } = await import("@protomaps/basemaps");
  const flavor = namedFlavor(theme === "dark" ? "dark" : "grayscale");
  // Sin sprites: las capas con íconos (flechas, escudos, POIs) se quitan.
  const basemap = layers(
    "protomaps",
    {
      ...flavor,
      ...groundOf(palette),
      pois: undefined,
    },
    {
      lang: "es",
    },
  ).filter(
    (layer) =>
      !("layout" in layer && layer.layout && "icon-image" in layer.layout) &&
      // Nuestra capa trae el nombre y el color: los de OSM no coinciden, y sus
      // edificios sueltos manchan el tono.
      (barrios.length === 0 ||
        !["places_subplace", "buildings"].includes(layer.id)),
  );
  // Los barrios van debajo de las calles: el nombre y la traza se siguen leyendo.
  const streets = basemap.findIndex((layer) =>
    layer.id.startsWith("roads_tunnels"),
  );
  const under = streets < 0 ? basemap.length : streets;
  const hidden = { visibility: "none" } as const;
  const barrioLayers = [
    {
      id: "barrios",
      type: "fill",
      source: "barrios",
      paint: { "fill-color": "rgba(0,0,0,0)", "fill-opacity": 0.75 },
    },
    {
      id: "barrios-border",
      type: "line",
      source: "barrios",
      layout: hidden,
      paint: { "line-color": palette.halo, "line-width": 1 },
    },
  ];
  const verdictColor = [
    "match",
    ["get", "verdict"],
    "passes",
    palette.verdicts.passes,
    "almost",
    palette.verdicts.almost,
    "no",
    palette.verdicts.no,
    palette.verdicts.none,
  ] as const;
  const radius = (deciding: number, rest: number) => [
    "match",
    ["get", "verdict"],
    ["passes", "almost"],
    deciding,
    rest,
  ];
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
      barrios: { type: "geojson", data: barrioFeatures(barrios) },
      "barrio-labels": { type: "geojson", data: barrioLabels(barrios) },
      listings: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: points.map((point) => ({
            type: "Feature",
            id: point.key,
            properties: {
              key: point.key,
              verdict: point.verdict,
              rank: VERDICT_RANK[point.verdict],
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
      ...basemap.slice(0, under),
      ...barrioLayers,
      ...basemap.slice(under),
      {
        id: "barrio-labels",
        type: "symbol",
        source: "barrio-labels",
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Medium"],
          "text-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            10.5,
            14,
            13,
            17,
            16,
          ],
          "text-max-width": 7,
          "text-padding": 6,
          "symbol-sort-key": ["get", "order"],
        },
        paint: {
          "text-color": palette.label,
          "text-halo-color": palette.halo,
          "text-halo-width": 1.75,
        },
      },
      {
        id: "barrios-selected",
        type: "line",
        source: "barrios",
        filter: ["==", ["get", "key"], ""],
        paint: { "line-color": palette.ring, "line-width": 2.5 },
      },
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
        // Lo que decide, arriba.
        layout: { "circle-sort-key": ["get", "rank"] },
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            radius(5, 2),
            16,
            radius(9, 6),
          ],
          // La cuadra se dibuja hueca: el punto no es la casa.
          "circle-color": [
            "case",
            ["==", ["get", "drawn"], "block"],
            palette.halo,
            verdictColor,
          ],
          // De lejos, lo que no decide deja ver el barrio.
          ...Object.fromEntries(
            ["circle-opacity", "circle-stroke-opacity"].map((property) => [
              property,
              ["interpolate", ["linear"], ["zoom"], 11, radius(1, 0.55), 14, 1],
            ]),
          ),
          "circle-stroke-color": [
            "case",
            ["==", ["get", "drawn"], "block"],
            verdictColor,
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

/** El mapa base con los grises del tema: el color queda para los barrios. */
function groundOf({
  land,
  landUse,
  water,
  street,
  casing,
  quietLabel,
  halo,
}: Palette) {
  return {
    background: land,
    earth: land,
    water,
    ocean_label: quietLabel,
    // Parques, industrias y cuarteles, apenas más oscuros que el suelo.
    ...Object.fromEntries(
      [
        "park_a",
        "park_b",
        "wood_a",
        "wood_b",
        "scrub_a",
        "scrub_b",
        "hospital",
        "industrial",
        "school",
        "pedestrian",
        "sand",
        "beach",
        "aerodrome",
        "zoo",
        "military",
      ].map((kind) => [kind, landUse]),
    ),
    ...Object.fromEntries(
      [
        "other",
        "minor_service",
        "minor_a",
        "minor_b",
        "link",
        "major",
        "highway",
      ].map((kind) => [kind, street]),
    ),
    ...Object.fromEntries(
      ["minor_service", "minor", "link", "major", "highway"].flatMap((kind) => [
        [`${kind}_casing`, casing],
        [`${kind}_casing_early`, casing],
        [`${kind}_casing_late`, casing],
      ]),
    ),
    roads_label_minor: quietLabel,
    roads_label_minor_halo: halo,
    roads_label_major: quietLabel,
    roads_label_major_halo: halo,
  };
}

const VERDICT_RANK: Readonly<Record<ListingVerdict, number>> = {
  passes: 3,
  almost: 2,
  no: 1,
  none: 0,
  // «Revisar» se dibuja como lo que no tiene negocio: no compite (`F15-01`).
  review: 0,
};

type MapState = "loading" | "ready" | "failed";

/**
 * El mapa de los avisos (`F13-10`): MapLibre sobre el extracto propio de
 * Córdoba. Un clic o la tabla equivalente eligen un aviso y su resumen
 * aparece al lado con el enlace a la ficha.
 */
export function ListingMapView({
  points,
  barrios,
  initialLayer,
  bounds,
}: {
  readonly points: readonly MapViewPoint[];
  readonly barrios: readonly MapBarrio[];
  readonly initialLayer: BarrioLayerKind;
  readonly bounds: readonly [number, number, number, number] | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [state, setState] = useState<MapState>("loading");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedBarrio, setSelectedBarrio] = useState<string | null>(null);
  const [layer, setLayer] = useState<BarrioLayerKind>(initialLayer);
  const [theme, setTheme] = useState<Theme | null>(null);
  const select = (key: string | null) => {
    setSelected(key);
    setSelectedBarrio(null);
  };
  const selectBarrio = (key: string | null) => {
    setSelectedBarrio(key);
    setSelected(null);
  };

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
        const palette = paletteOf(element, theme);
        const style = await styleFor(theme, points, barrios, palette);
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
        // Una casa gana sobre el barrio en el que está.
        map.on("click", (event) => {
          const [hit] = map!.queryRenderedFeatures(event.point, {
            layers: ["listings"],
          });
          const [ground] =
            hit === undefined
              ? map!.queryRenderedFeatures(event.point, { layers: ["barrios"] })
              : [];
          setSelected((hit?.properties.key as string | undefined) ?? null);
          setSelectedBarrio(
            (ground?.properties.key as string | undefined) ?? null,
          );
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
  }, [theme, points, barrios, bounds]);

  // La capa de barrios se cambia sin rehacer el mapa.
  useEffect(() => {
    const map = mapRef.current;
    const element = container.current;
    if (map === null || element === null || state !== "ready") return;
    const { steps } = paletteOf(element, currentTheme());
    map.setPaintProperty(
      "barrios",
      "fill-color",
      layer === "none"
        ? "rgba(0,0,0,0)"
        : ([
            "match",
            ["coalesce", ["get", layer], -1],
            ...steps.flatMap((color, step) => [step, color]),
            "rgba(0,0,0,0)",
          ] as unknown as import("maplibre-gl").ExpressionSpecification),
    );
    map.setLayoutProperty(
      "barrios-border",
      "visibility",
      layer === "none" ? "none" : "visible",
    );
    map.setLayoutProperty("barrio-labels", "text-font", [
      "case",
      ["==", ["get", `${layer}_borrowed`], true],
      ["literal", ["Noto Sans Italic"]],
      ["literal", ["Noto Sans Medium"]],
    ]);
  }, [layer, state]);

  useEffect(() => {
    const map = mapRef.current;
    if (map === null || state !== "ready") return;
    map.setFilter("barrios-selected", [
      "==",
      ["get", "key"],
      selectedBarrio ?? "",
    ]);
  }, [selectedBarrio, state]);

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
  const barrioOf = (key: string | null) =>
    key === null ? null : (barrios.find((one) => one.key === key) ?? null);
  const chosenBarrio = barrioOf(selectedBarrio);
  const ground = barrioOf(chosen?.barrio ?? null);
  const standing =
    ground === null || layer === "none"
      ? null
      : barrioStanding(ground, layer, rankedCount(barrios, layer));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      {barrios.length === 0 ? null : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:col-span-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Barrios</span>
            <Segmented
              label="Qué colorea los barrios"
              options={BARRIO_LAYERS}
              value={layer}
              onChange={setLayer}
            />
          </div>
          {layer === "none" ? null : (
            <BarrioRamp barrios={barrios} kind={layer} />
          )}
        </div>
      )}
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
        aria-label="Lo elegido en el mapa"
        aria-live="polite"
        className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm"
      >
        {chosenBarrio !== null ? (
          <BarrioPanel
            barrio={chosenBarrio}
            barrios={barrios}
            onClose={() => selectBarrio(null)}
          />
        ) : chosen === null ? (
          <MapLegend />
        ) : (
          <>
            <p className="flex items-center gap-2 font-medium">
              <PortalMarks portals={chosen.portals} />
              {chosen.title}
            </p>
            <ul className="flex flex-col gap-1 text-muted-foreground">
              {chosen.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
              {ground === null || standing === null ? null : (
                <li className="numeric">
                  Barrio (
                  {BARRIO_LAYERS.find(
                    (option) => option.value === layer,
                  )!.label.toLowerCase()}
                  ): {standing}
                </li>
              )}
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
                onClick={() => select(null)}
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Soltar
              </button>
            </div>
          </>
        )}
      </aside>
      {layer === "none" || barrios.length === 0 ? null : (
        <BarrioTable
          barrios={barrios}
          kind={layer}
          selected={selectedBarrio}
          onSelect={selectBarrio}
        />
      )}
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
                    <PortalMarks
                      portals={point.portals}
                      className="mr-1.5 align-middle"
                    />
                    {point.lines.join(" · ")}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      aria-pressed={point.key === selected}
                      onClick={() => {
                        select(point.key);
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

const LEGEND: readonly (readonly [string, string])[] = [
  ["bg-positive-fill", "Pasa"],
  ["bg-warning-fill", "A negociar"],
  ["bg-muted-foreground/70", "No"],
  ["bg-muted-foreground/40", "Sin negocio"],
  ["border-2 border-muted-foreground bg-background", "Hueco: sólo la cuadra"],
  ["border-[1.5px] border-foreground", "Anillo: en tu cartera"],
];

/** Sin aviso elegido: qué dice cada punto. */
function MapLegend() {
  return (
    <ul aria-label="Leyenda del mapa" className="flex flex-col gap-2">
      {LEGEND.map(([shape, label]) => (
        <li key={label} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn("inline-block size-3 rounded-full", shape)}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}
