import { describe, expect, it } from "vitest";

import { parseListingCapture } from "../../../src/modules/real-estate/domain/listing-capture";
import { PRICE_CUTS_TWICE } from "../../../src/modules/real-estate/infrastructure/synthetic-listings";
import {
  PHOTO_CACHE_LIMIT,
  pruneCache,
  withPhotoFingerprints,
} from "./photo-fingerprints";

const parsed = parseListingCapture({
  ...PRICE_CUTS_TWICE.captures[0],
  photoDhashes: [],
});
if (!parsed.ok) throw new Error("fixture");
const CAPTURE = parsed.capture;
const URLS = ["https://cdn/1.webp", "https://cdn/2.webp"];

describe("huellas de fotos en el service worker", () => {
  it("calcula, cachea y no vuelve a bajar las mismas fotos", async () => {
    const fetched: string[] = [];
    const dhashOf = async (url: string) => {
      fetched.push(url);
      return url.endsWith("1.webp") ? "0123456789abcdef" : "fedcba9876543210";
    };
    const first = await withPhotoFingerprints({
      captures: [CAPTURE],
      photoUrls: { [CAPTURE.externalId]: URLS },
      cache: {},
      now: "2026-11-30T10:00:00.000Z",
      dhashOf,
    });
    expect(first.captures[0].photoDhashes).toEqual([
      "0123456789abcdef",
      "fedcba9876543210",
    ]);
    expect(first.computed).toBe(2);
    const second = await withPhotoFingerprints({
      captures: [CAPTURE],
      photoUrls: { [CAPTURE.externalId]: URLS },
      cache: first.cache,
      now: "2026-12-01T10:00:00.000Z",
      dhashOf,
    });
    expect(second.computed).toBe(0);
    expect(fetched).toHaveLength(2);
    expect(second.captures[0].photoDhashes).toEqual(
      first.captures[0].photoDhashes,
    );
  });

  it("omite una foto que no baja y no cachea si no bajó ninguna", async () => {
    const partial = await withPhotoFingerprints({
      captures: [CAPTURE],
      photoUrls: { [CAPTURE.externalId]: URLS },
      cache: {},
      now: "2026-11-30T10:00:00.000Z",
      dhashOf: async (url) => {
        if (url.endsWith("2.webp")) throw new Error("photo_http_403");
        return "0123456789abcdef";
      },
    });
    expect(partial.captures[0].photoDhashes).toEqual(["0123456789abcdef"]);
    const none = await withPhotoFingerprints({
      captures: [CAPTURE],
      photoUrls: { [CAPTURE.externalId]: URLS },
      cache: {},
      now: "2026-11-30T10:00:00.000Z",
      dhashOf: async () => {
        throw new Error("offline");
      },
    });
    expect(none.captures[0].photoDhashes).toEqual([]);
    expect(none.cache).toEqual({});
  });

  it("sin fotos la captura viaja igual", async () => {
    const result = await withPhotoFingerprints({
      captures: [CAPTURE],
      photoUrls: {},
      cache: {},
      now: "2026-11-30T10:00:00.000Z",
      dhashOf: async () => "0123456789abcdef",
    });
    expect(result.captures[0]).toBe(CAPTURE);
  });

  it("la caché guarda las entradas más recientes", () => {
    const cache = Object.fromEntries(
      Array.from({ length: PHOTO_CACHE_LIMIT + 2 }, (_, index) => [
        `k${index}`,
        {
          photos: "x",
          dhashes: ["0123456789abcdef"],
          at: new Date(Date.UTC(2026, 0, 1) + index * 1000).toISOString(),
        },
      ]),
    );
    const pruned = pruneCache(cache);
    expect(Object.keys(pruned)).toHaveLength(PHOTO_CACHE_LIMIT);
    expect(pruned.k0).toBeUndefined();
    expect(pruned[`k${PHOTO_CACHE_LIMIT + 1}`]).toBeDefined();
  });
});
