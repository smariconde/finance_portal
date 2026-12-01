import type { RealEstatePortal } from "./listing-capture";

/**
 * Desde cuándo está publicado un aviso (`listing-age-1.0.0`, `F13-16`).
 *
 * Remax no publica la fecha de alta, pero numera los avisos en orden: el `id`
 * de la tarjeta es un contador nacional que baja estrictamente con «más
 * recientes» (medido el 2026-12-01). Con eso y lo que el barrido ya vio salen
 * dos cotas, las dos de datos guardados y ninguna estimada:
 *
 * - **Alta no después de** (`createdOnOrBefore`): el primer avistaje del
 *   propio aviso, o el de cualquier aviso del mismo portal con un número
 *   mayor o igual, o un ancla declarada que ya había llegado a ese número. Un
 *   número se asigna antes que cualquier número mayor.
 * - **Alta después de** (`createdAfter`): el comienzo del último día barrido
 *   antes de ese avistaje. El barrido visita todos los días la primera página
 *   de «más recientes»: un aviso con un número mayor que todo lo visto ese día
 *   no estaba publicado todavía, porque habría salido arriba. Se toma el
 *   comienzo del día, no el instante, porque la primera página no es la
 *   primera visita del día (los seguidos van antes). Sin un día barrido antes,
 *   o sin número, no hay cota: el aviso puede ser de antes de que el portal
 *   empezara a barrer.
 *
 * Los días publicados son entonces «al menos» (desde la cota superior) y, si
 * hay cota inferior, «como mucho». «Nuevo» es «como mucho siete días»: un
 * aviso viejo que el barrido encuentra por primera vez en una página profunda
 * ya no lo es (lo era en `listing-price-history-1.1.0`).
 *
 * El alta es la del portal: un aviso que se cargó y se publicó después, o
 * que la inmobiliaria dio de baja y volvió a cargar con otro número, cuenta
 * desde su número.
 */
export const LISTING_AGE_VERSION = "listing-age-1.0.0";

const DAY_MS = 86_400_000;
const BUENOS_AIRES_OFFSET_MS = -3 * 3_600_000;

export type AgedListing = {
  readonly key: string;
  readonly source: RealEstatePortal;
  readonly firstSeenAt: string;
  readonly portalSequence: number | null;
};

/**
 * Un ancla declarada: en `at` el portal ya había asignado `maxSequence`
 * (una página archivada que lo mostraba). Sólo acerca la cota superior.
 */
export type SequenceAnchor = {
  readonly source: RealEstatePortal;
  readonly at: string;
  readonly maxSequence: number;
  /** De dónde sale: la URL archivada, para revisarla. */
  readonly evidence: string;
};

export type ListingAgeBasis =
  /** Cota superior de otro aviso con número mayor, o de un ancla. */
  | "sequence"
  /** Sin número o sin nada mejor: su propio primer avistaje. */
  | "own_first_seen";

export type ListingAge = {
  readonly version: typeof LISTING_AGE_VERSION;
  readonly createdOnOrBefore: string;
  readonly createdAfter: string | null;
  readonly basis: ListingAgeBasis;
};

/** El comienzo del día de Buenos Aires de un instante, como instante UTC. */
function buenosAiresDayStart(instant: number): number {
  const local = instant + BUENOS_AIRES_OFFSET_MS;
  return (
    local - (((local % DAY_MS) + DAY_MS) % DAY_MS) - BUENOS_AIRES_OFFSET_MS
  );
}

export function listingAges(input: {
  readonly listings: readonly AgedListing[];
  readonly anchors?: readonly SequenceAnchor[];
}): ReadonlyMap<string, ListingAge> {
  const ages = new Map<string, ListingAge>();
  const bySource = new Map<RealEstatePortal, AgedListing[]>();
  for (const listing of input.listings) {
    const list = bySource.get(listing.source);
    if (list === undefined) bySource.set(listing.source, [listing]);
    else list.push(listing);
  }

  for (const [source, listings] of bySource) {
    // Los días en que el portal se barrió: los de algún primer avistaje.
    const sweptDays = [
      ...new Set(
        listings.map((listing) =>
          buenosAiresDayStart(Date.parse(listing.firstSeenAt)),
        ),
      ),
    ].sort((a, b) => a - b);

    // Cotas superiores por número: el mínimo avistaje de todo número ≥ n.
    const points: { sequence: number; at: number }[] = [
      ...listings.flatMap((listing) =>
        listing.portalSequence === null
          ? []
          : [
              {
                sequence: listing.portalSequence,
                at: Date.parse(listing.firstSeenAt),
              },
            ],
      ),
      ...(input.anchors ?? [])
        .filter((anchor) => anchor.source === source)
        .map((anchor) => ({
          sequence: anchor.maxSequence,
          at: Date.parse(anchor.at),
        })),
    ].sort((a, b) => b.sequence - a.sequence);
    const suffixMin: number[] = [];
    let running = Number.POSITIVE_INFINITY;
    for (const point of points) {
      running = Math.min(running, point.at);
      suffixMin.push(running);
    }
    /** El mínimo avistaje entre los números ≥ `sequence`. */
    const boundFor = (sequence: number): number => {
      // `points` baja por número: el último índice con número ≥ `sequence`.
      let low = 0;
      let high = points.length - 1;
      let found = -1;
      while (low <= high) {
        const middle = (low + high) >> 1;
        if (points[middle].sequence >= sequence) {
          found = middle;
          low = middle + 1;
        } else high = middle - 1;
      }
      return found === -1 ? Number.POSITIVE_INFINITY : suffixMin[found];
    };

    for (const listing of listings) {
      const own = Date.parse(listing.firstSeenAt);
      if (listing.portalSequence === null) {
        ages.set(listing.key, {
          version: LISTING_AGE_VERSION,
          createdOnOrBefore: listing.firstSeenAt,
          createdAfter: null,
          basis: "own_first_seen",
        });
        continue;
      }
      const bound = Math.min(own, boundFor(listing.portalSequence));
      const boundDay = buenosAiresDayStart(bound);
      // El último día barrido antes del día de la cota.
      let previousDay: number | null = null;
      for (const day of sweptDays) {
        if (day < boundDay) previousDay = day;
        else break;
      }
      ages.set(listing.key, {
        version: LISTING_AGE_VERSION,
        createdOnOrBefore: new Date(bound).toISOString(),
        createdAfter:
          previousDay === null ? null : new Date(previousDay).toISOString(),
        basis: bound < own ? "sequence" : "own_first_seen",
      });
    }
  }
  return ages;
}

/** Días publicados al menos y como mucho, al instante `now`. */
export function daysListedRange(
  age: Pick<ListingAge, "createdOnOrBefore" | "createdAfter">,
  now: string,
): { readonly atLeast: number; readonly atMost: number | null } {
  const at = Date.parse(now);
  return {
    atLeast: Math.max(
      0,
      Math.floor((at - Date.parse(age.createdOnOrBefore)) / DAY_MS),
    ),
    atMost:
      age.createdAfter === null
        ? null
        : Math.max(0, Math.ceil((at - Date.parse(age.createdAfter)) / DAY_MS)),
  };
}
