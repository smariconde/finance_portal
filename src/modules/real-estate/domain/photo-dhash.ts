/**
 * La huella de una foto (ADR 0089, Decisión 4): un dHash de 64 bits que viaja
 * en lugar de la foto. La misma foto subida por dos agencias, recomprimida o
 * achicada, queda a pocos bits; dos fotos distintas, lejos.
 *
 * `photo-dhash-1.0.0`:
 *
 * - la imagen llega como luminancia de 8 bits por píxel, de cualquier tamaño
 *   (el service worker la decodifica y la pasa a gris con
 *   `(299 R + 587 G + 114 B) / 1000`, entero);
 * - se reduce a 9 × 8 promediando cada celda (caja, no vecino más cercano: un
 *   vecino más cercano cambia con el tamaño de la imagen);
 * - cada bit dice si una celda es más clara que la de su derecha, fila por
 *   fila, el primero de la fila 0 en el bit más alto;
 * - sale en 16 caracteres hex minúscula.
 *
 * Una foto casi lisa —un logo, un fondo blanco, «sin foto»— da una huella con
 * casi todos los bits iguales que coincide con cualquier otra foto lisa: no es
 * evidencia (`informativeDhash`).
 */
export const PHOTO_DHASH_VERSION = "photo-dhash-1.0.0";

/** Luma entera de un píxel RGB. */
export function luma(red: number, green: number, blue: number): number {
  return Math.floor((299 * red + 587 * green + 114 * blue) / 1000);
}

/** Pasa RGBA (como `ImageData.data`) a luminancia. */
export function grayFromRgba(rgba: ArrayLike<number>): Uint8Array {
  const pixels = Math.floor(rgba.length / 4);
  const gray = new Uint8Array(pixels);
  for (let index = 0; index < pixels; index += 1) {
    gray[index] = luma(
      rgba[index * 4],
      rgba[index * 4 + 1],
      rgba[index * 4 + 2],
    );
  }
  return gray;
}

const COLUMNS = 9;
const ROWS = 8;

/**
 * Promedio de cada celda de una grilla de `columns × rows` sobre la imagen.
 * Una imagen más chica que la grilla repite píxeles: cada celda toma al menos
 * uno.
 */
function cellMeans(
  gray: ArrayLike<number>,
  width: number,
  height: number,
): number[] {
  const means: number[] = [];
  for (let row = 0; row < ROWS; row += 1) {
    const top = Math.floor((row * height) / ROWS);
    const bottom = Math.max(top + 1, Math.floor(((row + 1) * height) / ROWS));
    for (let column = 0; column < COLUMNS; column += 1) {
      const left = Math.floor((column * width) / COLUMNS);
      const right = Math.max(
        left + 1,
        Math.floor(((column + 1) * width) / COLUMNS),
      );
      let sum = 0;
      for (let y = top; y < bottom; y += 1) {
        for (let x = left; x < right; x += 1) sum += gray[y * width + x];
      }
      means.push(sum / ((bottom - top) * (right - left)));
    }
  }
  return means;
}

export function photoDhash(
  gray: ArrayLike<number>,
  width: number,
  height: number,
): string {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    gray.length < width * height
  )
    throw new Error("photo_dhash_bad_dimensions");
  const means = cellMeans(gray, width, height);
  let hex = "";
  let nibble = 0;
  let bits = 0;
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS - 1; column += 1) {
      const brighter =
        means[row * COLUMNS + column] > means[row * COLUMNS + column + 1];
      nibble = (nibble << 1) | (brighter ? 1 : 0);
      bits += 1;
      if (bits === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bits = 0;
      }
    }
  }
  return hex;
}

/** Bits en uno de una huella de 64 bits en hex. */
export function popcount64(hash: string): number {
  let count = 0;
  for (const character of hash) {
    let nibble = Number.parseInt(character, 16);
    while (nibble > 0) {
      count += nibble & 1;
      nibble >>= 1;
    }
  }
  return count;
}

/**
 * Una foto lisa no distingue nada: con menos de 8 bits en uno (o en cero) la
 * huella coincide con la de cualquier otra foto lisa.
 */
export function informativeDhash(hash: string): boolean {
  const ones = popcount64(hash);
  return ones >= 8 && ones <= 56;
}
