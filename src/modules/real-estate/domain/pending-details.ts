import type { BarrioNeighbors } from "./avm-comparable";
import type { PropertyType } from "./listing-capture";

/**
 * Las casas en venta a las que les falta la ficha (`pending-details-1.0.0`,
 * `F15-22`): la tarjeta trae el precio pero no la superficie que valúa, y nadie
 * abrió el aviso. Medido el 2026-12-28 en Production: 591 de las 601 casas en
 * venta de La Voz, 555 de ellas de dueño directo.
 *
 * Sin superficie no hay USD/m² ni banda. Lo único que se puede decir es cuánto
 * pide contra la **mediana de lo que piden** las casas del mismo tipo y
 * dormitorios en su barrio y los que lo tocan: no es un valor ni un veredicto,
 * es en qué orden conviene ir a leer las fichas. Con menos de cinco no hay
 * comparación.
 *
 * El orden: primero lo que pide menos que las parecidas; después lo que no
 * tiene con qué compararse; al final lo que pide menos del 30 % de ellas, que
 * casi siempre es un anticipo o un precio mal cargado.
 */
export const PENDING_DETAILS_VERSION = "pending-details-1.0.0";

export const PENDING_DETAILS_PARAMETERS = {
  minPeers: 5,
  /** `precio / mediana − 1` debajo de la cual el precio no se cree. */
  implausibleGap: -0.7,
} as const;

/** Una casa con precio y sin la superficie que valúa. */
export type UnsizedUnit = {
  readonly key: string;
  readonly propertyType: PropertyType;
  /** Dólares enteros, o `null` sin precio ni tipo de cambio. */
  readonly priceUsd: number | null;
  readonly bedrooms: number | null;
  readonly barrio: string | null;
  readonly detailSeen: boolean;
};

export type PendingDetail = {
  /** La mediana de lo que piden las parecidas, o `null` sin cinco. */
  readonly medianUsd: number | null;
  readonly peers: number;
  /** `precio / mediana − 1`, o `null` sin comparación. */
  readonly gap: number | null;
};

type Peer = {
  readonly propertyType: PropertyType;
  readonly bedrooms: number | null;
  readonly barrio: string | null;
  readonly priceUsd: number;
};

const groupOf = (type: PropertyType, bedrooms: number, barrio: string) =>
  `${type}|${bedrooms}|${barrio}`;

/** El lector de lo que piden las parecidas; agrupa el mercado una vez. */
export function pendingDetailReader(
  valued: Iterable<Peer>,
  neighbors?: BarrioNeighbors,
): (unit: UnsizedUnit) => PendingDetail {
  const groups = new Map<string, number[]>();
  for (const { propertyType, bedrooms, barrio, priceUsd } of valued) {
    if (bedrooms === null || barrio === null) continue;
    const key = groupOf(propertyType, bedrooms, barrio);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [priceUsd]);
    else group.push(priceUsd);
  }
  return ({ propertyType, bedrooms, barrio, priceUsd }) => {
    if (bedrooms === null || barrio === null)
      return { medianUsd: null, peers: 0, gap: null };
    const zone = new Set([barrio, ...(neighbors?.get(barrio) ?? [])]);
    const prices = [...zone]
      .flatMap((own) => groups.get(groupOf(propertyType, bedrooms, own)) ?? [])
      .sort((a, b) => a - b);
    const peers = prices.length;
    if (peers < PENDING_DETAILS_PARAMETERS.minPeers)
      return { medianUsd: null, peers, gap: null };
    const middle = Math.floor(peers / 2);
    const medianUsd = Math.round(
      peers % 2 === 1
        ? prices[middle]
        : (prices[middle - 1] + prices[middle]) / 2,
    );
    return {
      medianUsd,
      peers,
      gap: priceUsd === null ? null : priceUsd / medianUsd - 1,
    };
  };
}

function groupRank({ gap }: PendingDetail): number {
  if (gap === null) return 1;
  return gap < PENDING_DETAILS_PARAMETERS.implausibleGap ? 2 : 0;
}

/** Qué ficha conviene leer antes; empates por clave. */
export function comparePendingDetails(
  a: { readonly key: string; readonly pendingDetail: PendingDetail },
  b: { readonly key: string; readonly pendingDetail: PendingDetail },
): number {
  return (
    groupRank(a.pendingDetail) - groupRank(b.pendingDetail) ||
    (a.pendingDetail.gap ?? 0) - (b.pendingDetail.gap ?? 0) ||
    (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  );
}
