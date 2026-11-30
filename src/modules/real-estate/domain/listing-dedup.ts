import type {
  ListingCurrency,
  Operation,
  PropertyType,
  RealEstatePortal,
} from "./listing-capture";
import { informativeDhash } from "./photo-dhash";

/**
 * ¿Dos avisos son la misma casa? (`listing-dedup-1.0.0`, ADR 0089, Decisión
 * 4, `docs/real-estate/market-model.md` §5).
 *
 * La pregunta se hace sólo entre avisos de la misma operación y el mismo
 * tipo. Antes de sumar evidencia, un **veto**: si los dos publican una
 * superficie, ambientes o dormitorios y no coinciden (±5 % en superficie), o
 * sus pines distan más de un kilómetro, no son la misma casa, digan lo que
 * digan las fotos (un desarrollo usa las mismas fotos del amenity para todas
 * sus unidades).
 *
 * Después, pesos versionados:
 *
 * | evidencia                                      | peso |
 * | ---------------------------------------------- | ---: |
 * | cada foto en común (dHash a ≤ 8 bits), hasta 2  | 0,35 |
 * | descripción en común (SimHash a ≤ 6 bits)       | 0,20 |
 * | superficie que coincide (±5 %)                  | 0,15 |
 * | mismo precio publicado, misma moneda            | 0,15 |
 * | pines a ≤ 30 m                                  | 0,10 |
 * | mismos ambientes o dormitorios                  | 0,05 |
 *
 * Con 0,85 o más **y** dos fotos en común, el vínculo se afirma; con 0,45 o
 * más, es candidato y lo decide el owner; un candidato nunca entra en un
 * cálculo. Sin fotos no hay afirmación posible: los avisos de un barrio
 * cerrado comparten pin y superficie, y sólo las fotos los separan.
 *
 * Una foto que aparece en cuatro avisos o más no es evidencia de nada (la
 * foto del frente de un edificio, el render de un loteo): se descarta antes
 * de comparar (`stockPhotos`). Una foto lisa tampoco (`informativeDhash`).
 *
 * Los umbrales son provisionales hasta medirlos sobre los dHash reales del
 * barrido (`F13-05`).
 */
export const LISTING_DEDUP_VERSION = "listing-dedup-1.0.0";

export const DEDUP_WEIGHTS = {
  photo: 0.35,
  description: 0.2,
  surface: 0.15,
  price: 0.15,
  pin: 0.1,
  rooms: 0.05,
} as const;

export const DEDUP_THRESHOLDS = {
  affirmed: 0.85,
  candidate: 0.45,
  affirmedMinPhotos: 2,
  photoBits: 8,
  descriptionBits: 6,
  surfaceTolerance: 0.05,
  pinNearM: 30,
  pinFarM: 1000,
  stockPhotoListings: 4,
} as const;

export type DedupListing = {
  /** Identidad estable del aviso: `source.externalId`. */
  readonly key: string;
  readonly source: RealEstatePortal;
  readonly agency: string | null;
  readonly operation: Operation;
  readonly propertyType: PropertyType;
  readonly priceAmount: string | null;
  readonly priceCurrency: ListingCurrency | null;
  readonly coveredAreaM2: string | null;
  readonly landAreaM2: string | null;
  readonly rooms: number | null;
  readonly bedrooms: number | null;
  readonly latitude: string | null;
  readonly longitude: string | null;
  readonly descriptionSimhash: string | null;
  readonly photoDhashes: readonly string[];
};

export type DedupVeto =
  "surface_differs" | "rooms_differ" | "bedrooms_differ" | "pins_far_apart";

export type DedupEvidence = {
  readonly photosInCommon: number;
  readonly descriptionMatch: boolean;
  readonly surfaceMatch: boolean;
  readonly samePrice: boolean;
  readonly pinDistanceM: number | null;
  readonly roomsMatch: boolean;
};

export type DedupVerdict = "affirmed" | "candidate";

export type DedupMatch = {
  /** Las claves ordenadas: `a < b`. */
  readonly a: string;
  readonly b: string;
  readonly score: number;
  readonly verdict: DedupVerdict;
  readonly evidence: DedupEvidence;
};

const MASK_32 = 0xffffffff;

function bits32(value: number): number {
  let v = value - ((value >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

type Hash64 = readonly [number, number];

function parse64(hex: string): Hash64 {
  return [
    Number.parseInt(hex.slice(0, 8), 16) & MASK_32,
    Number.parseInt(hex.slice(8, 16), 16) & MASK_32,
  ];
}

function distance(a: Hash64, b: Hash64): number {
  return bits32((a[0] ^ b[0]) >>> 0) + bits32((a[1] ^ b[1]) >>> 0);
}

/** Distancia en metros entre dos puntos cercanos (equirectangular). */
export function metersBetween(
  latA: number,
  lonA: number,
  latB: number,
  lonB: number,
): number {
  const radians = Math.PI / 180;
  const x = (lonB - lonA) * radians * Math.cos(((latA + latB) / 2) * radians);
  const y = (latB - latA) * radians;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

function within(a: string | null, b: string | null, tolerance: number) {
  if (a === null || b === null) return null;
  const x = Number(a);
  const y = Number(b);
  return Math.abs(x - y) <= tolerance * Math.max(x, y);
}

type Prepared = {
  readonly listing: DedupListing;
  readonly photos: readonly Hash64[];
  readonly text: Hash64 | null;
};

/**
 * Las fotos que se repiten en demasiados avisos: cada huella se agrupa con
 * las que están a ≤ 8 bits y, si el grupo toca `stockPhotoListings` avisos o
 * más, ninguna de ellas cuenta.
 */
export function stockPhotos(
  listings: readonly DedupListing[],
): ReadonlySet<string> {
  const all: { hex: string; hash: Hash64; key: string }[] = [];
  for (const listing of listings)
    for (const hex of listing.photoDhashes)
      all.push({ hex, hash: parse64(hex), key: listing.key });
  const stock = new Set<string>();
  for (const photo of all) {
    const owners = new Set<string>();
    for (const other of all)
      if (distance(photo.hash, other.hash) <= DEDUP_THRESHOLDS.photoBits)
        owners.add(other.key);
    if (owners.size >= DEDUP_THRESHOLDS.stockPhotoListings)
      stock.add(photo.hex);
  }
  return stock;
}

function prepare(listing: DedupListing, stock: ReadonlySet<string>): Prepared {
  return {
    listing,
    photos: listing.photoDhashes
      .filter((hex) => informativeDhash(hex) && !stock.has(hex))
      .map(parse64),
    text:
      listing.descriptionSimhash === null
        ? null
        : parse64(listing.descriptionSimhash),
  };
}

/** Fotos de `a` que tienen una pareja distinta en `b`. */
function photosInCommon(a: readonly Hash64[], b: readonly Hash64[]): number {
  const used = new Set<number>();
  let matches = 0;
  for (const photo of a) {
    for (let index = 0; index < b.length; index += 1) {
      if (used.has(index)) continue;
      if (distance(photo, b[index]) <= DEDUP_THRESHOLDS.photoBits) {
        used.add(index);
        matches += 1;
        break;
      }
    }
  }
  return matches;
}

export type PairOutcome =
  | { readonly kind: "veto"; readonly veto: DedupVeto }
  | {
      readonly kind: "scored";
      readonly score: number;
      readonly evidence: DedupEvidence;
    };

function comparePrepared(left: Prepared, right: Prepared): PairOutcome {
  const a = left.listing;
  const b = right.listing;
  const covered = within(
    a.coveredAreaM2,
    b.coveredAreaM2,
    DEDUP_THRESHOLDS.surfaceTolerance,
  );
  const land = within(
    a.landAreaM2,
    b.landAreaM2,
    DEDUP_THRESHOLDS.surfaceTolerance,
  );
  if (covered === false || land === false)
    return { kind: "veto", veto: "surface_differs" };
  if (a.rooms !== null && b.rooms !== null && a.rooms !== b.rooms)
    return { kind: "veto", veto: "rooms_differ" };
  if (a.bedrooms !== null && b.bedrooms !== null && a.bedrooms !== b.bedrooms)
    return { kind: "veto", veto: "bedrooms_differ" };

  let pinDistanceM: number | null = null;
  if (
    a.latitude !== null &&
    a.longitude !== null &&
    b.latitude !== null &&
    b.longitude !== null
  ) {
    pinDistanceM = metersBetween(
      Number(a.latitude),
      Number(a.longitude),
      Number(b.latitude),
      Number(b.longitude),
    );
    if (pinDistanceM > DEDUP_THRESHOLDS.pinFarM)
      return { kind: "veto", veto: "pins_far_apart" };
  }

  const photos = Math.min(
    photosInCommon(left.photos, right.photos),
    DEDUP_THRESHOLDS.affirmedMinPhotos,
  );
  const descriptionMatch =
    left.text !== null &&
    right.text !== null &&
    distance(left.text, right.text) <= DEDUP_THRESHOLDS.descriptionBits;
  const surfaceMatch = covered === true || land === true;
  const samePrice =
    a.priceAmount !== null &&
    a.priceCurrency !== null &&
    a.priceCurrency === b.priceCurrency &&
    b.priceAmount !== null &&
    Number(a.priceAmount) === Number(b.priceAmount);
  const roomsMatch =
    (a.rooms !== null && a.rooms === b.rooms) ||
    (a.bedrooms !== null && a.bedrooms === b.bedrooms);
  const pinNear =
    pinDistanceM !== null && pinDistanceM <= DEDUP_THRESHOLDS.pinNearM;

  const score =
    photos * DEDUP_WEIGHTS.photo +
    (descriptionMatch ? DEDUP_WEIGHTS.description : 0) +
    (surfaceMatch ? DEDUP_WEIGHTS.surface : 0) +
    (samePrice ? DEDUP_WEIGHTS.price : 0) +
    (pinNear ? DEDUP_WEIGHTS.pin : 0) +
    (roomsMatch ? DEDUP_WEIGHTS.rooms : 0);

  return {
    kind: "scored",
    // Dos decimales: la suma de pesos en `number` no arrastra 0,8499999.
    score: Math.round(score * 100) / 100,
    evidence: {
      photosInCommon: photos,
      descriptionMatch,
      surfaceMatch,
      samePrice,
      pinDistanceM: pinDistanceM === null ? null : Math.round(pinDistanceM),
      roomsMatch,
    },
  };
}

export function verdictOf(
  score: number,
  photosInCommon: number,
): DedupVerdict | null {
  if (
    score >= DEDUP_THRESHOLDS.affirmed &&
    photosInCommon >= DEDUP_THRESHOLDS.affirmedMinPhotos
  )
    return "affirmed";
  if (score >= DEDUP_THRESHOLDS.candidate) return "candidate";
  return null;
}

/** Compara dos avisos sueltos, sin el descarte de fotos repetidas. */
export function compareListings(a: DedupListing, b: DedupListing): PairOutcome {
  if (a.operation !== b.operation || a.propertyType !== b.propertyType)
    return { kind: "veto", veto: "surface_differs" };
  const none = new Set<string>();
  return comparePrepared(prepare(a, none), prepare(b, none));
}

/**
 * Todos los pares afirmados o candidatos. Se compara dentro de cada grupo de
 * operación y tipo; con miles de avisos por grupo sigue siendo barato (cinco
 * por cinco huellas por par, enteros de 32 bits).
 */
export function findListingMatches(
  listings: readonly DedupListing[],
): readonly DedupMatch[] {
  const stock = stockPhotos(listings);
  const groups = new Map<string, Prepared[]>();
  for (const listing of listings) {
    const group = `${listing.operation}:${listing.propertyType}`;
    const prepared = prepare(listing, stock);
    const members = groups.get(group);
    if (members === undefined) groups.set(group, [prepared]);
    else members.push(prepared);
  }

  const matches: DedupMatch[] = [];
  for (const members of groups.values()) {
    members.sort((x, y) =>
      x.listing.key < y.listing.key
        ? -1
        : x.listing.key > y.listing.key
          ? 1
          : 0,
    );
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        const outcome = comparePrepared(members[i], members[j]);
        if (outcome.kind === "veto") continue;
        const verdict = verdictOf(
          outcome.score,
          outcome.evidence.photosInCommon,
        );
        if (verdict === null) continue;
        matches.push({
          a: members[i].listing.key,
          b: members[j].listing.key,
          score: outcome.score,
          verdict,
          evidence: outcome.evidence,
        });
      }
    }
  }
  return matches;
}
