import {
  REAL_ESTATE_PORTALS,
  type RealEstatePortal,
} from "@/modules/real-estate/domain/listing-capture";

import { foldText } from "./query-data";

/**
 * Cómo `search` encuentra una casa por lo que el owner tiene a mano
 * (`property-search-1.0.0`, `F15-15`): la dirección como la diría —«Santa Rosa
 * al 2500»— o el enlace del aviso, con o sin parámetros de seguimiento.
 *
 * Una altura distinta no es la misma casa y no coincide. La misma cuadra sí
 * coincide, con menos puntaje: RE/MAX redondea la altura a la centena, así que
 * quien busca 2534 tiene que ver el aviso que dice 2500.
 */
export const PROPERTY_SEARCH_VERSION = "property-search-1.0.0";

/** Palabras que acompañan una dirección y no la distinguen. */
const FILLER = new Set([
  "al",
  "altura",
  "alt",
  "av",
  "avda",
  "avenida",
  "bv",
  "blvd",
  "boulevard",
  "bulevar",
  "calle",
  "pje",
  "pasaje",
  "nro",
  "numero",
  "n",
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "en",
]);

type AddressTokens = {
  readonly words: readonly string[];
  /** La altura: el primer número de tres cifras o más. */
  readonly height: number | null;
};

function tokensOf(text: string): AddressTokens {
  const parts = foldText(text)
    // «2.500» es una altura, no dos números.
    .replace(/(\d)\.(\d{3})(?!\d)/gu, "$1$2")
    .split(/[^a-z0-9ñ]+/u)
    .filter((part) => part !== "" && !FILLER.has(part));
  const at = parts.findIndex((part) => /^\d{3,5}$/u.test(part));
  return {
    // «9 de Julio»: un número corto es parte del nombre de la calle.
    words: parts.filter((_, index) => index !== at),
    height: at < 0 ? null : Number(parts[at]),
  };
}

/**
 * Cuánto se parece una dirección a lo buscado, 0–95: 95 calle y altura, 70 la
 * calle sin altura pedida, 60 la misma cuadra, 45 la calle de un aviso que no
 * publica altura, 0 lo demás. Las palabras que no están en la dirección pueden
 * ser del barrio, pero alguna tiene que ser de la calle.
 */
export function addressScore(
  query: string,
  address: string | null,
  barrioName: string | null,
): number {
  if (address === null) return 0;
  const wanted = tokensOf(query);
  if (!wanted.words.some((word) => word.length >= 3)) return 0;
  const published = tokensOf(address);
  const street = new Set(published.words);
  const barrio = new Set(barrioName === null ? [] : tokensOf(barrioName).words);
  let onStreet = 0;
  for (const word of wanted.words) {
    if (street.has(word)) onStreet += 1;
    else if (!barrio.has(word)) return 0;
  }
  if (onStreet === 0) return 0;
  if (wanted.height === null) return 70;
  if (published.height === null) return 45;
  if (wanted.height === published.height) return 95;
  return Math.floor(wanted.height / 100) === Math.floor(published.height / 100)
    ? 60
    : 0;
}

export type PropertyUrl =
  /** La clave del aviso está en la propia URL. */
  | { readonly kind: "key"; readonly key: string }
  /** Las URL canónicas posibles de un aviso guardado. */
  | { readonly kind: "urls"; readonly urls: readonly string[] }
  /** Una dirección web que no es de un portal que el owner captura. */
  | { readonly kind: "unknown_portal"; readonly host: string };

/** El aviso de La Voz lleva su número en la ruta y no mira ni el tipo ni el slug. */
const LAVOZ_PATH = /^\/avisos\/inmuebles\/[a-z-]+\/([1-9][0-9]{0,11})(?:\/|$)/u;

function portalOfHost(host: string): RealEstatePortal | null {
  return (
    REAL_ESTATE_PORTALS.find(
      ({ hostSuffix }) =>
        host === hostSuffix || host.endsWith(`.${hostSuffix}`),
    )?.sourceId ?? null
  );
}

/** Lo buscado, si es un enlace; `null` si es otra cosa. Nunca se abre. */
export function propertyUrlOf(text: string): PropertyUrl | null {
  const raw = text.trim();
  if (/\s/u.test(raw)) return null;
  const absolute = /^https?:\/\//iu.test(raw)
    ? raw
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+\//iu.test(raw)
      ? `https://${raw}`
      : null;
  if (absolute === null || !URL.canParse(absolute)) return null;
  const url = new URL(absolute);
  const portal = portalOfHost(url.hostname);
  if (portal === null) return { kind: "unknown_portal", host: url.hostname };
  if (portal === "lavoz-clasificados") {
    const id = LAVOZ_PATH.exec(url.pathname)?.[1];
    if (id !== undefined) return { kind: "key", key: `${portal}.${id}` };
  }
  // Canónica: sin parámetros, fragmento, credenciales ni barra final.
  const path = url.pathname.replace(/\/+$/u, "");
  const bare = url.hostname.replace(/^www\./u, "");
  return {
    kind: "urls",
    urls: [`https://${url.hostname}`, `https://www.${bare}`, `https://${bare}`]
      .map((origin) => `${origin}${path}`)
      .filter((value, index, all) => all.indexOf(value) === index),
  };
}
