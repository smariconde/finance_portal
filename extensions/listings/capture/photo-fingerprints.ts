import type { ListingCapture } from "../../../src/modules/real-estate/domain/listing-capture";
import {
  grayFromRgba,
  photoDhash,
} from "../../../src/modules/real-estate/domain/photo-dhash";

/**
 * Las huellas de las fotos de cada captura (`photo-dhash-1.0.0`, `F13-05`).
 * El service worker baja la foto chica de la tarjeta —la que la página ya
 * mostró—, la pasa a gris y manda sólo el dHash: ninguna foto ni URL sale de
 * la extensión.
 *
 * Una caché por aviso guarda qué fotos ya se hashearon: un aviso que se ve
 * todos los días con las mismas fotos no se vuelve a bajar. Una foto que no
 * baja (un `403`, una red caída) se omite; si ninguna baja, la captura viaja
 * sin huellas y el servidor no escribe nada.
 */
export const PHOTO_CACHE_LIMIT = 5_000;
const CONCURRENCY = 3;

export type PhotoCacheEntry = {
  /** Las URLs, unidas: si cambian, se vuelve a calcular. */
  readonly photos: string;
  readonly dhashes: readonly string[];
  readonly at: string;
};

export type PhotoCache = Readonly<Record<string, PhotoCacheEntry>>;

export type DhashOf = (url: string) => Promise<string>;

/** Baja una foto y calcula su dHash con `OffscreenCanvas`. */
export async function dhashFromUrl(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(`photo_http_${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("photo_no_canvas");
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return photoDhash(grayFromRgba(data), bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function hashAll(
  urls: readonly string[],
  dhashOf: DhashOf,
): Promise<readonly string[]> {
  const results: (string | null)[] = new Array(urls.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await dhashOf(urls[index]);
      } catch {
        results[index] = null;
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker),
  );
  return results.filter((hash): hash is string => hash !== null);
}

/** Deja en la caché las entradas más recientes. */
export function pruneCache(cache: PhotoCache): PhotoCache {
  const entries = Object.entries(cache);
  if (entries.length <= PHOTO_CACHE_LIMIT) return cache;
  entries.sort((a, b) => Date.parse(b[1].at) - Date.parse(a[1].at));
  return Object.fromEntries(entries.slice(0, PHOTO_CACHE_LIMIT));
}

export async function withPhotoFingerprints(input: {
  readonly captures: readonly ListingCapture[];
  readonly photoUrls: Readonly<Record<string, readonly string[]>>;
  readonly cache: PhotoCache;
  readonly now: string;
  readonly dhashOf: DhashOf;
}): Promise<{
  readonly captures: readonly ListingCapture[];
  readonly cache: PhotoCache;
  readonly computed: number;
}> {
  const cache: Record<string, PhotoCacheEntry> = { ...input.cache };
  let computed = 0;
  const captures: ListingCapture[] = [];
  for (const capture of input.captures) {
    const urls = input.photoUrls[capture.externalId] ?? [];
    if (urls.length === 0) {
      captures.push(capture);
      continue;
    }
    const key = `${capture.source}:${capture.externalId}`;
    const photos = urls.join(" ");
    let entry = cache[key];
    if (entry === undefined || entry.photos !== photos) {
      const dhashes = await hashAll(urls, input.dhashOf);
      computed += urls.length;
      entry = { photos, dhashes, at: input.now };
      // Sin ninguna huella no se cachea: la próxima vez se reintenta.
      if (dhashes.length > 0) cache[key] = entry;
    } else {
      cache[key] = { ...entry, at: input.now };
    }
    captures.push({
      ...capture,
      photoDhashes: [...entry.dhashes].slice(
        0,
        Math.min(5, capture.photoCount),
      ),
    });
  }
  return { captures, cache: pruneCache(cache), computed };
}
