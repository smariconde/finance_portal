import {
  predictBand,
  readSegment,
  type AreaEstimate,
  type AvmSegment,
  type AvmUnit,
  type AvmUnitReading,
  type BarrioNeighbors,
} from "./avm-comparable";
import type { PropertyType } from "./listing-capture";

/**
 * El valor de una casa que publica su **lote** y no sus metros cubiertos
 * (`lot-valuation-1.0.0`, `F15-24`). La Voz es así: su «Superficie Total» es el
 * terreno, y la cubierta está sólo en la ficha. Medido el 2026-12-28: 591 de
 * sus 601 casas en venta quedaban sin valor por eso, aunque casi todas dicen
 * lote, dormitorios, baños y barrio.
 *
 * Dos ajustes con el mismo modelo de `avm-comparable` y otra superficie:
 *
 * - **Cuánto se pide**: el precio por m² de lote, con lote, dormitorios, baños,
 *   valor de la tierra y barrio, sobre **todas** las casas con lote, midan o no
 *   lo cubierto. No usa ningún metro estimado. Error mediano fuera de muestra
 *   25,7 % (22,4 % en Remax, 28,9 % en las tarjetas de La Voz) contra 20,8 % del
 *   modelo con metros cubiertos: la banda sale más ancha, y es la suya.
 * - **Cuántos metros tiene**: los cubiertos por m² de lote, sobre las casas que
 *   los publican. Error mediano 17,2 %. Sólo sirve para la obra y el USD/m²;
 *   se muestra como estimado, con su p25–p75.
 *
 * Una casa estimada **nunca** enseña: no entra al modelo por m² cubierto, ni es
 * comparable ni par de otra. Cuando el barrido lee su ficha, los metros
 * publicados reemplazan a los estimados.
 */
export const LOT_VALUATION_VERSION = "lot-valuation-1.0.0";

/** Los tipos con lote propio que La Voz publica sin superficie cubierta. */
export const LOT_VALUED: ReadonlySet<PropertyType> = new Set(["house"]);

/** Una casa con lote y sin metros cubiertos: `areaM2` y `usdPerM2` faltan. */
export type LotSubject = Omit<AvmUnit, "areaM2" | "usdPerM2" | "areaEstimate">;

export type LotValuation = {
  /** Las mismas casas con los metros estimados. */
  readonly units: readonly AvmUnit[];
  /** El segmento con que se leen: su banda y su percentil salen del lote. */
  readonly segment: Extract<AvmSegment, { status: "published" }>;
};

/** La casa medida por su lote; los dormitorios ocupan el lugar de los ambientes. */
function byLot(unit: LotSubject, value: number, landAreaM2: number): AvmUnit {
  return {
    ...unit,
    priceUsd: value,
    usdPerM2: value / landAreaM2,
    areaM2: landAreaM2,
    landAreaM2: null,
    rooms: unit.bedrooms,
    // La tarjeta no trae lo que sólo dice la ficha: con ella leída tampoco se usa.
    detailSeen: false,
  };
}

/**
 * Valúa por el lote las casas de `subjects`. `null` si no hay ninguna o si
 * alguno de los dos ajustes no llega a las treinta que pide una banda.
 */
export function valueByLot(input: {
  readonly propertyType: PropertyType;
  /** Las casas con metros cubiertos publicados. */
  readonly measured: readonly AvmUnit[];
  readonly subjects: readonly LotSubject[];
  /** El segmento por m² cubierto: su modelo sigue valiendo para la casa. */
  readonly covered: AvmSegment | undefined;
  readonly window: { readonly from: string; readonly to: string };
  readonly neighbors?: BarrioNeighbors;
}): LotValuation | null {
  const { propertyType, window, neighbors, covered } = input;
  if (covered?.status !== "published") return null;
  const withLot = input.measured.flatMap((unit) =>
    unit.landAreaM2 === null ? [] : [{ unit, lot: unit.landAreaM2 }],
  );
  const subjects = input.subjects.flatMap((unit) =>
    unit.landAreaM2 !== null && unit.landAreaM2 > 0
      ? [{ unit, lot: unit.landAreaM2 }]
      : [],
  );
  if (subjects.length === 0) return null;
  const price = readSegment({
    propertyType,
    units: [...withLot, ...subjects].map(({ unit, lot }) =>
      byLot(unit, unit.priceUsd, lot),
    ),
    window,
    neighbors,
  });
  const area = readSegment({
    propertyType,
    units: withLot.map(({ unit, lot }) => byLot(unit, unit.areaM2, lot)),
    window,
    neighbors,
  });
  if (price.status !== "published" || area.status !== "published") return null;

  const units: AvmUnit[] = [];
  const readings = new Map<string, AvmUnitReading>();
  for (const { unit, lot } of subjects) {
    const { p25, p50, p75 } = predictBand(area, byLot(unit, 1, lot)).total;
    if (!(p50 > 0)) continue;
    const areaEstimate: AreaEstimate = { fromM2: p25, toM2: p75 };
    units.push({
      ...unit,
      areaM2: p50,
      usdPerM2: unit.priceUsd / p50,
      areaEstimate,
    });
    const reading = price.units.get(unit.key)!;
    const perM2 = (value: number) => Math.round(value / p50);
    readings.set(unit.key, {
      ...reading,
      bandPerM2: {
        p25: perM2(reading.bandTotal.p25),
        p50: perM2(reading.bandTotal.p50),
        p75: perM2(reading.bandTotal.p75),
      },
    });
  }
  return {
    units,
    segment: {
      ...price,
      surfaceBasis: covered.surfaceBasis,
      valuedBy: "lot",
      units: readings,
      // La casa sin parte del patio se compara consigo misma por m² cubierto.
      model: covered.model,
    },
  };
}
