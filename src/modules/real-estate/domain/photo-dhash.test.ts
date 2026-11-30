import { describe, expect, it } from "vitest";

import { hammingDistance64 } from "./description-simhash";
import {
  grayFromRgba,
  informativeDhash,
  luma,
  photoDhash,
  popcount64,
} from "./photo-dhash";

/** Una imagen sintética: f(x, y) en [0, 255]. */
function image(
  width: number,
  height: number,
  f: (x: number, y: number) => number,
): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      gray[y * width + x] = Math.max(0, Math.min(255, Math.round(f(x, y))));
  return gray;
}

const scene = (w: number, h: number) => (x: number, y: number) =>
  128 +
  90 * Math.sin((x / w) * 7.1 + (y / h) * 2.3) +
  30 * Math.cos((y / h) * 11.7);

describe("photo-dhash-1.0.0", () => {
  it("pasa RGBA a luma entera", () => {
    expect(luma(255, 255, 255)).toBe(255);
    expect(luma(0, 0, 0)).toBe(0);
    expect(luma(255, 0, 0)).toBe(76);
    expect([...grayFromRgba([255, 255, 255, 255, 0, 0, 255, 255])]).toEqual([
      255, 29,
    ]);
  });

  it("es de 64 bits en hex y determinista", () => {
    const gray = image(360, 200, scene(360, 200));
    const hash = photoDhash(gray, 360, 200);
    expect(hash).toMatch(/^[0-9a-f]{16}$/u);
    expect(photoDhash(gray, 360, 200)).toBe(hash);
  });

  it("deja la misma foto a otro tamaño a pocos bits", () => {
    const small = photoDhash(image(360, 200, scene(360, 200)), 360, 200);
    const big = photoDhash(image(720, 400, scene(720, 400)), 720, 400);
    expect(hammingDistance64(small, big)).toBeLessThanOrEqual(4);
  });

  it("tolera un poco de ruido de compresión", () => {
    const clean = image(360, 200, scene(360, 200));
    const noisy = image(
      360,
      200,
      (x, y) => scene(360, 200)(x, y) + (((x * 31 + y * 17) % 7) - 3),
    );
    expect(
      hammingDistance64(
        photoDhash(clean, 360, 200),
        photoDhash(noisy, 360, 200),
      ),
    ).toBeLessThanOrEqual(4);
  });

  it("deja lejos otra foto", () => {
    const a = photoDhash(image(360, 200, scene(360, 200)), 360, 200);
    const b = photoDhash(
      image(360, 200, (x, y) => 128 + 100 * Math.cos(x / 9) * Math.sin(y / 13)),
      360,
      200,
    );
    expect(hammingDistance64(a, b)).toBeGreaterThan(16);
  });

  it("una foto lisa no es informativa", () => {
    const flat = photoDhash(
      image(50, 50, () => 200),
      50,
      50,
    );
    expect(flat).toBe("0000000000000000");
    expect(informativeDhash(flat)).toBe(false);
    expect(popcount64("ffffffffffffffff")).toBe(64);
    expect(informativeDhash("ffffffffffffffff")).toBe(false);
    expect(
      informativeDhash(photoDhash(image(360, 200, scene(360, 200)), 360, 200)),
    ).toBe(true);
  });

  it("acepta una imagen más chica que la grilla", () => {
    expect(
      photoDhash(
        image(3, 2, (x) => x * 80),
        3,
        2,
      ),
    ).toMatch(/^[0-9a-f]{16}$/u);
  });

  it("rechaza dimensiones que no cierran", () => {
    expect(() => photoDhash(new Uint8Array(10), 4, 4)).toThrow(
      "photo_dhash_bad_dimensions",
    );
    expect(() => photoDhash(new Uint8Array(10), 0, 4)).toThrow();
    expect(() => photoDhash(new Uint8Array(16), 4.5, 4)).toThrow();
  });
});
