import { normalizedWords } from "./description-simhash";

/**
 * Qué se vende de verdad (`sale-object-1.0.0`, `F13-26`): frases sobre el
 * título y la descripción que dicen que el aviso **no** es la venta de la
 * propiedad entera, aunque el portal lo publique como casa o departamento.
 *
 * Se calcula en el navegador, como `listing-features-1.0.0`: viaja el motivo
 * y el código de la frase, nunca el texto. Es una **propuesta**: el owner la
 * confirma o la descarta (`listing-exclusion-1.0.0`), y sin frase no propone
 * nada. El texto se normaliza igual que el SimHash (minúsculas, sin tildes,
 * palabras `[a-z0-9]+`), así «50%» llega como «50».
 *
 * Medido el 2026-12-03 sobre 360 tarjetas de venta en Capital: Remax tiene un
 * tipo `fondo_de_comercio` (3) que el adapter ya deja afuera, y ningún título
 * de los otros 357 dice nada de esto; el caso real vive en la descripción.
 * Por eso las frases son estrechas: un «llave» suelto es «llave en mano» o
 * «entrega de llaves», y un «anticipo y cuotas» de un pozo publica el precio
 * entero, así que ninguno de los dos propone.
 *
 * `1.1.0` (`F13-04`, owner 2026-12-19): un título que nombra otra localidad de
 * la provincia propone `other_locality`. Medido ese día: 7 de 569 avisos de La
 * Voz son de otra localidad (Capilla del Monte, Villa Allende, Cosquín,
 * Saldán, Villa María) aunque el anunciante cargó la ciudad como Córdoba, y
 * uno tenía un pin propio en General Paz. Sólo el título, porque la
 * descripción dice «a 20 minutos de Carlos Paz»; y la lista deja afuera lo que
 * también es calle, barrio o camino de Capital («Santa Rosa», «Villa
 * Belgrano», «San Francisco»), y no cuenta un nombre precedido por «camino
 * a», «ruta», «avenida» o «minutos de».
 */
export const SALE_OBJECT_VERSION = "sale-object-1.1.0";

/** Por qué un aviso no es la venta de la propiedad, en orden de precedencia. */
export const NOT_PROPERTY_REASONS = [
  "business_goodwill",
  "partial_price",
  "rights_transfer",
  "bare_ownership",
  "fractional_share",
  "other_locality",
] as const;

export type NotPropertyReason = (typeof NOT_PROPERTY_REASONS)[number];

/** Lo que propone una frase: el motivo y qué frase lo disparó. */
export type SaleObjectSignal = {
  readonly reason: NotPropertyReason;
  readonly phrase: string;
};

const PHRASES: readonly (readonly [NotPropertyReason, string, RegExp])[] = [
  ["business_goodwill", "fondo_de_comercio", /\bfondos? de comercio\b/u],
  ["business_goodwill", "valor_llave", /\b(valor|derecho) (de )?llave\b/u],
  [
    "business_goodwill",
    "venta_de_negocio",
    /\bventa (de|del) (negocio|comercio)\b|\btransferencia (de|del) (negocio|comercio|fondo)\b/u,
  ],
  [
    "business_goodwill",
    "negocio_funcionando",
    /\bnegocio (funcionando|en marcha)\b/u,
  ],
  [
    "partial_price",
    "cuotas_restantes",
    /\b(faltan|restan|quedan|saldo de|resto en)( [a-z0-9]+){0,3} cuotas\b/u,
  ],
  ["partial_price", "plan_de_ahorro", /\bplan(es)? de ahorro\b/u],
  ["partial_price", "cuotas_pagas", /\b\d+ cuotas (pagas|pagadas|abonadas)\b/u],
  [
    "rights_transfer",
    "cesion",
    /\bcesion (de )?(boleto|derechos|posicion|contrato|cuotas)\b/u,
  ],
  [
    "rights_transfer",
    "venta_de_derechos",
    /\bventa de derechos\b(?! posesorios)/u,
  ],
  ["bare_ownership", "nuda_propiedad", /\bnuda propiedad\b/u],
  ["bare_ownership", "usufructo", /\busufructo\b/u],
  ["fractional_share", "cuota_parte", /\bcuota ?parte\b/u],
  [
    "fractional_share",
    "indiviso",
    /\b(parte|porcentaje|proporcion) indivis[ao]\b|\b\d{1,2} (por ciento )?indivis[ao]\b/u,
  ],
];

/**
 * La primera frase en orden de precedencia, o `null`. Los textos son el
 * título y la descripción tal como los publica el portal; un `null` no cuenta.
 */
export function saleObjectSignal(
  texts: readonly (string | null)[],
): SaleObjectSignal | null {
  const text = texts
    .filter((value): value is string => value !== null)
    .map((value) => normalizedWords(value).join(" "))
    .join(" . ");
  for (const [reason, phrase, pattern] of PHRASES) {
    if (pattern.test(text)) return { reason, phrase };
  }
  return null;
}

/**
 * Localidades de la provincia fuera de Córdoba Capital, por su código de frase
 * y su nombre normalizado. Ninguna es también un barrio o una calle conocida
 * de Capital: esas quedan afuera aunque sean localidades.
 */
export const OTHER_LOCALITIES: Readonly<Record<string, string>> = {
  capilla_del_monte: "capilla del monte",
  villa_carlos_paz: "carlos paz",
  cosquin: "cosquin",
  la_falda: "la falda",
  huerta_grande: "huerta grande",
  valle_hermoso: "valle hermoso",
  la_cumbre: "la cumbre",
  villa_giardino: "villa giardino",
  los_cocos: "los cocos",
  san_marcos_sierras: "san marcos sierras",
  tanti: "tanti",
  icho_cruz: "icho cruz",
  cuesta_blanca: "cuesta blanca",
  mayu_sumaj: "mayu sumaj",
  san_antonio_de_arredondo: "san antonio de arredondo",
  villa_allende: "villa allende",
  mendiolaza: "mendiolaza",
  unquillo: "unquillo",
  rio_ceballos: "rio ceballos",
  salsipuedes: "salsipuedes",
  agua_de_oro: "agua de oro",
  la_granja: "la granja",
  ascochinga: "ascochinga",
  saldan: "saldan",
  la_calera: "la calera",
  malagueno: "malagueno",
  juarez_celman: "juarez celman",
  jesus_maria: "jesus maria",
  colonia_caroya: "colonia caroya",
  alta_gracia: "alta gracia",
  anisacate: "anisacate",
  despenaderos: "despenaderos",
  villa_general_belgrano: "villa general belgrano",
  la_cumbrecita: "la cumbrecita",
  santa_rosa_de_calamuchita: "santa rosa de calamuchita",
  villa_del_dique: "villa del dique",
  villa_rumipal: "villa rumipal",
  embalse: "embalse",
  los_reartes: "los reartes",
  potrero_de_garay: "potrero de garay",
  mina_clavero: "mina clavero",
  nono: "nono",
  villa_cura_brochero: "cura brochero",
  rio_cuarto: "rio cuarto",
  rio_tercero: "rio tercero",
  villa_maria: "villa maria",
  bell_ville: "bell ville",
};

/** Lo que, antes del nombre, dice que no es donde está el aviso. */
const NOT_THERE =
  /(?:^| )(camino|ruta|autopista|av|avda|avenida|calle|hacia|cerca|minutos|min|km|kilometros|cuadras)( (a|al|de|del))?$/u;

/** El título nombra otra localidad, o `null`. */
export function otherLocalitySignal(
  title: string | null,
): SaleObjectSignal | null {
  if (title === null) return null;
  const text = normalizedWords(title).join(" ");
  for (const [phrase, name] of Object.entries(OTHER_LOCALITIES)) {
    const pattern = new RegExp(`(?:^| )${name}(?= |$)`, "gu");
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(0, match.index).trimEnd();
      if (!NOT_THERE.test(before)) return { reason: "other_locality", phrase };
    }
  }
  return null;
}

/**
 * Lo que un aviso propone excluir: una frase de venta parcial en el título o
 * la descripción y, si no hay, otra localidad en el título.
 */
export function listingSaleObject(
  title: string | null,
  others: readonly (string | null)[],
): SaleObjectSignal | null {
  return saleObjectSignal([title, ...others]) ?? otherLocalitySignal(title);
}

/** Los códigos de frase declarados, para validar lo que llega del navegador. */
export const SALE_OBJECT_PHRASES: readonly string[] = [
  ...PHRASES.map(([, phrase]) => phrase),
  ...Object.keys(OTHER_LOCALITIES),
];
