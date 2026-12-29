/**
 * El mapa del portal, compartido por la sidebar y la ubicación del header para
 * que los dos nombren igual cada lugar. Sin íconos: la sidebar los pone por
 * `href`, así esto se puede probar sin React.
 */
export type NavItem = { readonly href: string; readonly label: string };

export type NavSection = {
  readonly label: string;
  readonly items: readonly NavItem[];
};

export const HOME_ITEM: NavItem = { href: "/", label: "Inicio" };

/** Al lado de Inicio: el mercado es de las dos secciones (ADR 0088). */
export const CALENDAR_ITEM: NavItem = {
  href: "/calendario",
  label: "Calendario",
};

/**
 * También sin sección: lo que el asistente anota por el MCP cruza análisis,
 * trading e inmuebles (`F14-05`, ADR 0091).
 */
export const NOTEBOOK_ITEM: NavItem = { href: "/cuaderno", label: "Cuaderno" };

/** Las páginas sin sección, arriba de las secciones. */
export const TOP_ITEMS: readonly NavItem[] = [
  HOME_ITEM,
  CALENDAR_ITEM,
  NOTEBOOK_ITEM,
];

export const SETTINGS_ITEM: NavItem = {
  href: "/configuracion",
  label: "Configuración",
};

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: "Análisis",
    items: [
      { href: "/valuacion", label: "Valuación" },
      { href: "/sectores", label: "Matrices" },
      { href: "/argentina", label: "Argentina" },
      // Córdoba (Fase 13, ADR 0089): los avisos que capturó la extensión.
      { href: "/inmuebles", label: "Inmuebles" },
    ],
  },
  {
    // Las cuentas de IOL de la familia (Fase 16, ADR 0093).
    label: "Familia",
    items: [{ href: "/patrimonio", label: "Patrimonio" }],
  },
  {
    // Los ahorros del owner en Balanz (Fase 17, ADR 0094): otra plata que la familiar.
    label: "Personal",
    items: [{ href: "/ahorros", label: "Ahorros" }],
  },
  {
    // La cuenta Schwab y lo que se arma con ella (Fase 11, ADR 0076).
    label: "Trading",
    items: [
      { href: "/cuenta", label: "Cuenta" },
      { href: "/plan", label: "Plan" },
      { href: "/diario", label: "Diario" },
      { href: "/lecciones", label: "Lecciones" },
    ],
  },
];

/** `/plan` cubre `/plan/finviz`, pero no una ruta que sólo empiece igual. */
export function isWithin(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Un paso de la ubicación; `href` es `null` en la página actual y en la sección, que no es una página. */
export type Crumb = { readonly label: string; readonly href: string | null };

const FIXED_SEGMENTS: Readonly<Record<string, string>> = {
  referencia: "Corrida de referencia",
  divergencias: "Divergencias",
  finviz: "Finviz",
  estadisticas: "Estadísticas",
  cartera: "Cartera",
  mapa: "Mapa",
  hoy: "Hoy",
  plan: "Plan",
  rendimiento: "Rendimiento",
  historia: "Historia",
  "renta-fija": "Renta fija",
  catalogo: "Catálogo",
  emisores: "Emisores",
};

/**
 * El segmento dinámico de cada sección, como lo nombra su página. El sector se
 * escribe desde su código (`information-technology` → «Information
 * Technology», que es exactamente su rótulo); un trade o una lección dicen qué
 * son y su `h1` dice cuál.
 */
const DYNAMIC_SEGMENT: Readonly<Record<string, (segment: string) => string>> = {
  "/valuacion": (segment) => segment.toUpperCase(),
  "/sectores": (segment) =>
    segment
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" "),
  "/diario": () => "Trade",
  "/lecciones": () => "Lección",
  "/inmuebles": () => "Aviso",
};

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Las pestañas de Configuración que no son una página del mapa (`F15-05`). */
const SETTINGS_PAGES = [
  { href: "/transferencia", label: "Transferencia" },
] as const;

/**
 * Dónde está el owner: sección › página › lo que haya debajo. Una ruta que el
 * mapa no conoce devuelve una lista vacía y el header muestra el nombre del
 * portal, en vez de inventar un lugar.
 */
export function breadcrumbsFor(pathname: string): readonly Crumb[] {
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  if (path === HOME_ITEM.href) return [{ label: HOME_ITEM.label, href: null }];
  for (const item of [CALENDAR_ITEM, NOTEBOOK_ITEM, SETTINGS_ITEM]) {
    if (path === item.href) return [{ label: item.label, href: null }];
  }
  // Los parámetros de una sección (`/configuracion/inmuebles`) se llaman como
  // ella; los propios de Configuración, por su nombre.
  for (const { href, label } of [
    ...NAV_SECTIONS.flatMap(({ items }) => items),
    ...SETTINGS_PAGES,
  ]) {
    if (path === `${SETTINGS_ITEM.href}${href}`)
      return [
        { label: SETTINGS_ITEM.label, href: SETTINGS_ITEM.href },
        { label, href: null },
      ];
  }

  for (const section of NAV_SECTIONS) {
    const item = section.items.find((candidate) =>
      isWithin(path, candidate.href),
    );
    if (item === undefined) continue;

    const crumbs: Crumb[] = [
      { label: section.label, href: null },
      { label: item.label, href: item.href },
    ];
    let href = item.href;
    for (const segment of path.slice(item.href.length + 1).split("/")) {
      if (segment === "") continue;
      const label =
        FIXED_SEGMENTS[segment] ??
        DYNAMIC_SEGMENT[item.href]?.(decoded(segment));
      if (label === undefined) break;
      href = `${href}/${segment}`;
      crumbs.push({ label, href });
    }

    const last = crumbs.at(-1);
    if (last !== undefined) crumbs[crumbs.length - 1] = { ...last, href: null };
    return crumbs;
  }

  return [];
}
