import { normalizedWords } from "./description-simhash";

/**
 * Cómo se alquila (`rental-terms-1.0.0`, `F15-16`): por temporada, amoblado o
 * sin muebles. Se lee en el navegador sobre el título y la descripción, como
 * `sale-object-1.0.0`: viaja el código, nunca el texto. Un aviso que no lo dice
 * es `unknown`, nunca «sin muebles» por defecto.
 *
 * Un amoblado pide más por los muebles y un temporario cobra por noche o por
 * día: ninguno de los dos dice cuánto rinde una casa alquilada a dos años.
 *
 * Medido el 2026-12-21 sobre los avisos de alquiler guardados: once dicen
 * amoblado en su URL —uno cortado, «amoblad»— y ninguno temporario. Las frases
 * se cuidan de lo que no es el alquiler: «cocina amoblada» o «baño amueblado»
 * son muebles fijos, y «sin amoblar» es lo contrario.
 */
export const RENTAL_TERMS_VERSION = "rental-terms-1.0.0";

/** En orden de precedencia: el primero que se lee manda. */
export const RENTAL_TERMS = ["temporary", "furnished", "unfurnished"] as const;

export type RentalTerms = (typeof RENTAL_TERMS)[number];
export type RentalKind = RentalTerms | "unknown";

/**
 * Lo que nombra muebles o temporada sin decir cómo se alquila. Se saca antes de
 * leer, así «cocina amoblada» no vuelve amoblado un departamento vacío.
 */
const NOT_TERMS: readonly RegExp[] = [
  /\b(cocinas?|kitchenettes?|cocinetas?|barras?|mesadas?)( [a-z]+){0,3} (amoblad|amueblad)as?\b/gu,
  /\b(banos?|toilettes?|placards?|placares|vestidor(es)?|lavaderos?|bajo mesadas?)( [a-z]+){0,2} (amoblad|amueblad)[oa]s?\b/gu,
  /\bcon o sin (muebles|amoblar|amueblar)\b/gu,
  /\bno( [a-z]+){0,4} (temporari[oa]s?|temporal(es)?|airbnb|por (dia|noche))\b/gu,
  /\b(24|horas?|hs|veces|vez) por dia\b/gu,
];

const PHRASES: Readonly<Record<RentalTerms, RegExp>> = {
  temporary:
    /\btemporari[oa]s?\b|\b(alquiler(es)?|alquilo|contratos?) (por )?(temporal(es)?|temporadas?|turisticos?|diarios?)\b|\bpor (noche|dia)\b|\b(tarifa|valor|precio) diari[oa]\b|\bairbnb\b/u,
  furnished: /\b(semi ?)?(amoblad|amueblad)[oa]?s?\b|\bcon muebles\b/u,
  unfurnished:
    /\b(sin|no) (amoblar|amueblar|amoblad[oa]s?|amueblad[oa]s?|muebles)\b|\bdesamoblad[oa]s?\b/u,
};

/** Lo que dicen los textos sobre cómo se alquila, o `null` si no dicen nada. */
export function rentalTermsSignal(
  texts: readonly (string | null)[],
): RentalTerms | null {
  let text = texts
    .filter((value): value is string => value !== null)
    .map((value) => normalizedWords(value).join(" "))
    .join(" . ");
  for (const pattern of NOT_TERMS) text = text.replaceAll(pattern, " . ");
  if (PHRASES.temporary.test(text)) return "temporary";
  const withoutDenials = text.replaceAll(
    new RegExp(PHRASES.unfurnished.source, "gu"),
    " . ",
  );
  if (PHRASES.furnished.test(withoutDenials)) return "furnished";
  return PHRASES.unfurnished.test(text) ? "unfurnished" : null;
}

/**
 * Cómo se alquila una casa según todos sus avisos: el que lo dice completa al
 * que calla. Lo que leyó el navegador y, para un aviso guardado antes de
 * `F15-16`, lo que dice su URL, que repite el título.
 */
export function rentalKindOf(
  listings: readonly {
    readonly rentalTerms: RentalTerms | null;
    readonly canonicalUrl: string;
  }[],
): RentalKind {
  const said = new Set(
    listings.flatMap(({ rentalTerms, canonicalUrl }) => [
      rentalTerms,
      rentalTermsSignal([new URL(canonicalUrl).pathname]),
    ]),
  );
  return RENTAL_TERMS.find((terms) => said.has(terms)) ?? "unknown";
}

/**
 * Lo que un alquiler mensual puede ser, en dólares. Medido el 2026-12-21: de
 * 136 casas en alquiler, las posibles piden de 290 a 6.000 por mes y de 3,3 a
 * 22,1 por m²; afuera quedan un monoambiente a USD 280.000 —pesos cargados como
 * dólares— y dos departamentos de 44.675 y 74.221 m², un punto decimal perdido.
 * Los límites son anchos a propósito: separan lo imposible, no lo caro. Un
 * precio por noche que nadie nombró cae debajo de los dos.
 */
export const MONTHLY_RENT_BOUNDS = {
  usd: { from: 100, to: 20_000 },
  usdPerM2: { from: 1.5, to: 50 },
} as const;

/**
 * Por qué un precio no puede ser un alquiler mensual: el precio mismo o, si el
 * total es posible, la superficie. `null` si puede serlo.
 */
export function implausibleRent(rent: {
  readonly monthlyUsd: number;
  readonly areaM2: number;
}): "implausible_rent" | "implausible_area" | null {
  const { usd, usdPerM2 } = MONTHLY_RENT_BOUNDS;
  if (rent.monthlyUsd < usd.from || rent.monthlyUsd > usd.to)
    return "implausible_rent";
  const perM2 = rent.monthlyUsd / rent.areaM2;
  return perM2 < usdPerM2.from || perM2 > usdPerM2.to
    ? "implausible_area"
    : null;
}
