import type { AvmUnit, BarrioNeighbors } from "./avm-comparable";
import type { DealKind } from "./deal-kinds";

/**
 * Los pares de la zona (`zone-pairs-1.0.0`, `F15-17`, enmienda del 2026-12-21
 * de la ADR 0089): lo que piden las viviendas en venta del mismo tipo y los
 * mismos dormitorios, con superficie dentro de ±20 %, en el barrio de la casa y
 * los que lo tocan. Se lee **al lado** del p50 del modelo y nunca lo reemplaza.
 *
 * Medido el 2026-12-21: los pares erran más que el modelo (departamentos 19,5
 * contra 17,3 %; casas 22,1 contra 16,3 %), incluso donde más difieren. Por eso
 * la diferencia pide mirar la casa, no corrige su valor ni su veredicto. Con toda
 * la ciudad en vez de la zona el error de las casas era 38,5 %.
 *
 * El aviso sale desde 25 % de diferencia y con cinco pares (owner, 2026-12-21,
 * con la tabla). Los dormitorios sólo eligen pares: como atributo del modelo no
 * bajaban el error lo suficiente.
 */
export const ZONE_PAIRS_VERSION = "zone-pairs-1.0.0";

export const ZONE_PAIRS_PARAMETERS = {
  areaTolerance: 0.2,
  minPairs: 5,
  /** En puntos porcentuales del p50, para comparar enteros. */
  noticePercent: 25,
} as const;

type PairUnit = Pick<
  AvmUnit,
  "key" | "propertyType" | "bedrooms" | "barrio" | "areaM2" | "usdPerM2"
>;

/** Hacia dónde se alejan los pares del p50, desde el umbral del aviso. */
export type ZonePairsNotice = "below" | "above";

export type ZonePairs =
  | {
      readonly status: "compared";
      readonly n: number;
      /** La mediana por m² de los pares por la superficie de la casa. */
      readonly medianUsd: number;
      readonly medianUsdPerM2: number;
      /** `medianUsd / p50 − 1`. */
      readonly gap: number;
      readonly notice: ZonePairsNotice | null;
    }
  | { readonly status: "too_few"; readonly n: number }
  | {
      readonly status: "not_comparable";
      readonly reason: "not_a_home" | "no_bedrooms" | "no_barrio";
    };

const HOMES: ReadonlySet<AvmUnit["propertyType"]> = new Set([
  "apartment",
  "house",
  "ph",
]);

/** Si `other` tiene la superficie de un par de `subject` (±20 %, incluido). */
export function isPairArea(subjectM2: number, otherM2: number): boolean {
  return (
    Math.abs(otherM2 - subjectM2) <=
    subjectM2 * ZONE_PAIRS_PARAMETERS.areaTolerance + 1e-9
  );
}

const groupOf = (type: string, bedrooms: number, barrio: string) =>
  `${type}|${bedrooms}|${barrio}`;

/**
 * El lector de pares del mercado: agrupa las viviendas una vez, así cada casa
 * mira sólo las de su zona y no la cartera entera.
 */
export function zonePairsReader(
  units: Iterable<PairUnit>,
  neighbors?: BarrioNeighbors,
): (subject: PairUnit, p50: number) => ZonePairs {
  const groups = new Map<string, PairUnit[]>();
  for (const unit of units) {
    if (
      !HOMES.has(unit.propertyType) ||
      unit.bedrooms === null ||
      unit.barrio === null
    )
      continue;
    const key = groupOf(unit.propertyType, unit.bedrooms, unit.barrio);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [unit]);
    else group.push(unit);
  }
  return (subject, p50) => {
    const { propertyType, bedrooms, barrio } = subject;
    if (!HOMES.has(propertyType))
      return { status: "not_comparable", reason: "not_a_home" };
    if (bedrooms === null)
      return { status: "not_comparable", reason: "no_bedrooms" };
    if (barrio === null)
      return { status: "not_comparable", reason: "no_barrio" };
    const zone = new Set([barrio, ...(neighbors?.get(barrio) ?? [])]);
    const values = [...zone]
      .flatMap((own) => groups.get(groupOf(propertyType, bedrooms, own)) ?? [])
      .filter(
        (unit) =>
          unit.key !== subject.key && isPairArea(subject.areaM2, unit.areaM2),
      )
      .map((unit) => unit.usdPerM2)
      .sort((a, b) => a - b);
    const n = values.length;
    if (n < ZONE_PAIRS_PARAMETERS.minPairs || !(p50 > 0))
      return { status: "too_few", n };
    const middle = Math.floor(n / 2);
    const perM2 =
      n % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    const medianUsd = Math.round(perM2 * subject.areaM2);
    const far =
      Math.abs(medianUsd - p50) * 100 >=
      p50 * ZONE_PAIRS_PARAMETERS.noticePercent;
    return {
      status: "compared",
      n,
      medianUsd,
      medianUsdPerM2: Math.round(perM2),
      gap: medianUsd / p50 - 1,
      notice: !far ? null : medianUsd < p50 ? "below" : "above",
    };
  };
}

/**
 * Si el negocio se apoya en una referencia que los pares no acompañan: sólo los
 * que venden la casa usan su p50. Demoler y alquilar no.
 */
export function pairsQuestionSale(
  pairs: ZonePairs | undefined,
  kind: DealKind | null,
): boolean {
  return (
    pairs?.status === "compared" &&
    pairs.notice === "below" &&
    (kind === "flip" || kind === "expand")
  );
}
