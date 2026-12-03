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
 */
export const SALE_OBJECT_VERSION = "sale-object-1.0.0";

/** Por qué un aviso no es la venta de la propiedad, en orden de precedencia. */
export const NOT_PROPERTY_REASONS = [
  "business_goodwill",
  "partial_price",
  "rights_transfer",
  "bare_ownership",
  "fractional_share",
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

/** Los códigos de frase declarados, para validar lo que llega del navegador. */
export const SALE_OBJECT_PHRASES: readonly string[] = PHRASES.map(
  ([, phrase]) => phrase,
);
