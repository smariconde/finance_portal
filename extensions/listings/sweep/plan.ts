import { buenosAiresDate } from "../capture/status";

/**
 * Qué visita el barrido de un portal en un día (`listing-sweep-1.5.0`). Puro:
 * recibe lo que la extensión sabe y devuelve la lista de páginas en orden,
 * nunca más que el tope.
 *
 * **La mitad del día son listados.** Una página de listado trae el precio de
 * 24 avisos y una ficha el de uno: es lo único que se entera a tiempo de una
 * baja de precio. Hasta `1.1.0` toda ficha con más de siete días pasaba antes
 * que la rotación, y apenas hubo trece el barrido dejó de rotar para siempre:
 * medido el 2026-12-08, 1.126 de 1.363 avisos se habían visto un solo día
 * (`F13-29`). Con doce páginas de listado la ciudad entera se relee en unos
 * seis días.
 *
 * 1. **Seguidos**: las fichas que el owner marcó, todas las veces.
 * 2. **Pedidos del portal** (`F13-16`): la cartera y los mejores candidatos
 *    sin ficha, en el orden en que los pide y dejando lugar a lo no visto.
 * 3. **Búsquedas, primera página**, por «más recientes»: lo nuevo aparece
 *    arriba. Las del adapter siempre, más las que guardó el owner.
 *    Después las **búsquedas por turnos** (`1.5.0`, `F15-20`): las que cambian
 *    poco —locales, cocheras, oficinas— comparten `TURN_PAGES` por día y cada
 *    una sigue por su página siguiente. Cada búsqueda diaria le saca una página
 *    a la rotación: con trece en La Voz no quedaba ninguna.
 * 4. **Rotación** por las páginas profundas, con un cursor que avanza de un
 *    día a otro hasta la última página de cada búsqueda (`searchPageCounts`).
 * 5. **No vistos**: avisos que ni un listado ni su ficha mostraron en
 *    `UNSEEN_DAYS` —la rotación ya dio la vuelta y no estaban—, el más viejo
 *    primero: la ficha dice si siguen publicados y a qué precio.
 * 6. **Sin ficha**: lo que sobre del cupo de fichas, por lo visto más
 *    recientemente.
 *
 * Una ficha que no se pudo leer espera otros `UNSEEN_DAYS` (`1.3.0`, `F13-33`):
 * si no, los avisos caídos, que son siempre los más viejos, ocuparían el cupo
 * de no vistos todos los días. Los que el portal dio por inexistentes salen del
 * índice y vuelven solos si un listado los muestra.
 *
 * Lo que un cupo no usa lo toma el otro, y una URL no se visita dos veces en
 * el mismo día.
 */
export const LISTING_SWEEP_VERSION = "listing-sweep-1.5.0";

/** El tope declarado; uno guardado sólo puede bajarlo. */
export const MAX_PAGES_PER_PORTAL_PER_DAY = 25;
/** Días sin aparecer en ningún lado para ir a buscar un aviso a su ficha. */
export const UNSEEN_DAYS = 10;
/** Lugares que los pedidos del portal les dejan a los avisos no vistos. */
export const UNSEEN_RESERVE = 4;
/**
 * Tope de páginas de rotación por búsqueda cuando no se sabe cuántas tiene:
 * un resguardo, no la regla. Con la cuenta leída, manda la cuenta.
 */
export const MAX_ROTATION_PAGE = 200;

/** Páginas por día para todas las búsquedas por turnos de un portal. */
export const TURN_PAGES = 2;

export type VisitReason =
  | "followed"
  | "directed"
  | "search_first"
  | "search_turn"
  | "search_rotation"
  | "unseen"
  | "undetailed";

export type RotationCursor = {
  /** Índice de la búsqueda guardada que rota. */
  readonly search: number;
  /** Próxima página profunda (empieza en 1: la 0 ya es prioridad 2). */
  readonly page: number;
};

export const INITIAL_ROTATION: RotationCursor = { search: 0, page: 1 };

export type PlannedVisit = {
  readonly url: string;
  readonly reason: VisitReason;
  /** Para `search_rotation`: el cursor después de visitarla. */
  readonly rotationAfter?: RotationCursor;
};

/** Lo que la extensión recuerda de un aviso que ya capturó. */
export type IndexedListing = {
  readonly url: string;
  /** Última vez que se leyó su ficha; `null` si sólo se vio en tarjetas. */
  readonly lastDetailAt: string | null;
  readonly lastSeenAt: string;
  /** Cuándo se entró a su ficha y no se pudo leer, si fue lo último que pasó. */
  readonly unreadAt?: string;
};

export type PlanInput = {
  readonly now: string;
  /** El tope efectivo: el guardado, nunca por encima del declarado. */
  readonly cap: number;
  readonly followed: readonly string[];
  /** Fichas que pidió el portal, en su orden. */
  readonly directed: readonly string[];
  /** Búsquedas, ya con «más recientes» y sin página. */
  readonly searches: readonly string[];
  /** Búsquedas que se turnan en lugar de leerse todos los días. */
  readonly turns?: readonly string[];
  /** Cuántas páginas tiene cada búsqueda, la última vez que se leyó. */
  readonly pageCounts: Readonly<Record<string, number>>;
  readonly searchPageUrl: (search: string, page: number) => string;
  readonly index: readonly IndexedListing[];
  readonly rotation: RotationCursor;
};

export function effectiveCap(stored: number | null): number {
  if (stored === null || !Number.isInteger(stored) || stored < 0)
    return MAX_PAGES_PER_PORTAL_PER_DAY;
  return Math.min(stored, MAX_PAGES_PER_PORTAL_PER_DAY);
}

/** Las búsquedas del adapter y después las del owner, sin repetir. */
export function sweepSearches(
  defaults: readonly string[],
  saved: readonly string[],
): readonly string[] {
  return [...new Set([...defaults, ...saved])];
}

function lastPageOf(
  search: string | undefined,
  pageCounts: Readonly<Record<string, number>>,
): number {
  const count = search === undefined ? undefined : pageCounts[search];
  return count !== undefined && Number.isInteger(count) && count > 0
    ? Math.min(count - 1, MAX_ROTATION_PAGE)
    : MAX_ROTATION_PAGE;
}

export function nextRotation(
  cursor: RotationCursor,
  searches: readonly string[],
  pageCounts: Readonly<Record<string, number>> = {},
): RotationCursor {
  const searchCount = searches.length;
  if (searchCount === 0) return INITIAL_ROTATION;
  const search = cursor.search % searchCount;
  if (cursor.page + 1 > lastPageOf(searches[search], pageCounts))
    return { search: (search + 1) % searchCount, page: 1 };
  return { search, page: cursor.page + 1 };
}

/** Una página profunda vacía: la búsqueda se terminó, pasa a la siguiente. */
export function rotationAfterEmptyPage(
  cursor: RotationCursor,
  searchCount: number,
): RotationCursor {
  if (searchCount === 0) return INITIAL_ROTATION;
  return { search: (cursor.search + 1) % searchCount, page: 1 };
}

/**
 * Las páginas que le tocan hoy a las búsquedas por turnos. Sale de la fecha, sin
 * estado: un día perdido se recupera en la vuelta siguiente. Sin la cuenta de
 * páginas leída se pide la primera, que la trae.
 */
export function turnPages(
  now: string,
  turns: readonly string[],
  pageCounts: Readonly<Record<string, number>>,
): readonly { readonly search: string; readonly page: number }[] {
  if (turns.length === 0) return [];
  const day = Math.floor(Date.parse(buenosAiresDate(now)) / 86_400_000);
  return Array.from({ length: TURN_PAGES }, (_, index) => {
    const turn = day * TURN_PAGES + index;
    const search = turns[turn % turns.length];
    const pages =
      pageCounts[search] === undefined ? 1 : lastPageOf(search, pageCounts) + 1;
    return { search, page: Math.floor(turn / turns.length) % pages };
  });
}

export function planSweep(input: PlanInput): readonly PlannedVisit[] {
  const cap = effectiveCap(input.cap);
  const visits: PlannedVisit[] = [];
  const seen = new Set<string>();
  /** Agrega hasta `upTo` visitas en total; una URL repetida no ocupa lugar. */
  const push = (visit: PlannedVisit, upTo = cap) => {
    if (visits.length >= Math.min(cap, upTo) || seen.has(visit.url))
      return false;
    seen.add(visit.url);
    visits.push(visit);
    return true;
  };

  const unseenBefore = Date.parse(input.now) - UNSEEN_DAYS * 86_400_000;
  const readable = input.index.filter(
    (listing) =>
      listing.unreadAt === undefined ||
      Date.parse(listing.unreadAt) < unseenBefore,
  );
  const unseen = readable
    .filter((listing) => Date.parse(listing.lastSeenAt) < unseenBefore)
    .sort((a, b) => Date.parse(a.lastSeenAt) - Date.parse(b.lastSeenAt));
  const detailSlots =
    input.searches.length === 0 ? cap : cap - Math.ceil(cap / 2);

  for (const url of input.followed) push({ url, reason: "followed" });
  for (const url of input.directed)
    push(
      { url, reason: "directed" },
      detailSlots - Math.min(unseen.length, UNSEEN_RESERVE),
    );
  const unseenVisits = unseen
    .filter((listing) => !seen.has(listing.url))
    .slice(0, Math.max(0, detailSlots - visits.length));
  const undetailedVisits = readable
    .filter(
      (listing) =>
        listing.lastDetailAt === null &&
        !seen.has(listing.url) &&
        !unseenVisits.includes(listing),
    )
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));

  const listsUpTo =
    cap -
    Math.min(
      Math.max(0, detailSlots - visits.length),
      unseenVisits.length + undetailedVisits.length,
    );
  for (const search of input.searches)
    push(
      { url: input.searchPageUrl(search, 0), reason: "search_first" },
      listsUpTo,
    );
  for (const { search, page } of turnPages(
    input.now,
    input.turns ?? [],
    input.pageCounts,
  ))
    push(
      { url: input.searchPageUrl(search, page), reason: "search_turn" },
      listsUpTo,
    );
  let cursor = input.rotation;
  const searchCount = input.searches.length;
  for (
    let guard = 0;
    searchCount > 0 &&
    visits.length < listsUpTo &&
    guard < MAX_ROTATION_PAGE * 2;
    guard += 1
  ) {
    const search = input.searches[cursor.search % searchCount];
    const after = nextRotation(cursor, input.searches, input.pageCounts);
    // Una búsqueda de una sola página no tiene páginas profundas.
    if (cursor.page <= lastPageOf(search, input.pageCounts))
      push(
        {
          url: input.searchPageUrl(search, cursor.page),
          reason: "search_rotation",
          rotationAfter: after,
        },
        listsUpTo,
      );
    cursor = after;
  }

  for (const listing of unseenVisits)
    push({ url: listing.url, reason: "unseen" });
  for (const listing of undetailedVisits)
    push({ url: listing.url, reason: "undetailed" });
  // La rotación pudo quedarse sin páginas: el pedido que no entró, ahora sí.
  for (const url of input.directed) push({ url, reason: "directed" });
  return visits;
}
