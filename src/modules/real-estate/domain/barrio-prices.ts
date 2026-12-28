import {
  predictLog,
  quantileSorted,
  type AvmModel,
  type AvmUnit,
  type BarrioNeighbors,
} from "./avm-comparable";

/**
 * Cuánto se pide por **la misma propiedad** en cada barrio
 * (`barrio-prices-1.0.0`, `F15-23`): lo que colorea el mapa para saber de un
 * vistazo si un punto está en un sector caro o barato.
 *
 * La mediana de USD/m² del barrio no sirve: mezcla lotes grandes con chicos y
 * casas con obra. Se toma el modelo del segmento (`avm-comparable-1.3.0`) sin
 * su barrio ni el valor de su tierra, así que lo que cada aviso pide de más o
 * de menos contra lo que predicen su superficie, su lote, sus ambientes y sus
 * baños es del lugar. El barrio vale la **mediana** de esas diferencias —un
 * aviso mal cargado no lo mueve—, contraída hacia la de los barrios que lo
 * tocan con el peso de `neighborWeight` avisos.
 *
 * Los **terrenos** no alcanzan: partidos al azar en dos mitades, los barrios se
 * ordenan parecido en casas (0,82) y departamentos (0,81), y no en terrenos
 * (0,57, con 17 barrios de tres avisos). Ahí se lee la mediana del valor de la
 * tierra de la Provincia (`land-value-index-1.0.0`) en los puntos guardados, en
 * pesos por m² de la valuación, nunca pasada a dólares.
 *
 * Con menos de `minOwn` avisos propios el valor sale de la zona, con `minZone`
 * entre todos, y se marca (`isBorrowed`): sacando los avisos de cada barrio y
 * leyéndolo por los de al lado, las casas se ordenan a medias (0,43, error
 * mediano 13 %) y los departamentos nada (0,05), así que un departamento **no
 * toma prestado**. Sin eso no hay color: se dice que faltan avisos. Mide **precio pedido**, no seguridad ni
 * servicios, ni lo que se termina pagando.
 */
export const BARRIO_PRICES_VERSION = "barrio-prices-1.0.0";

export const BARRIO_PRICES_PARAMETERS = {
  minOwn: 3,
  minZone: 5,
  /** Cuántos avisos pesa la zona contra los propios. */
  neighborWeight: 3,
} as const;

/** Lo que se compara: la misma en todos los barrios. */
export const BARRIO_PRICE_TYPES = ["house", "apartment", "land"] as const;
export type BarrioPriceType = (typeof BARRIO_PRICE_TYPES)[number];
type ModelledType = Exclude<BarrioPriceType, "land">;

export const STANDARD_PROPERTY: Readonly<
  Record<
    ModelledType,
    Pick<AvmUnit, "areaM2" | "landAreaM2" | "rooms" | "bathrooms">
  >
> = {
  house: { areaM2: 120, landAreaM2: 300, rooms: 4, bathrooms: 2 },
  apartment: { areaM2: 50, landAreaM2: null, rooms: 2, bathrooms: 1 },
};

/** Si un barrio con pocos avisos se lee por los que lo tocan. */
const BORROWS: Readonly<Record<ModelledType, boolean>> = {
  house: true,
  apartment: false,
};

export type BarrioPrice = {
  /** Dólares por la propiedad de referencia; en `land`, $/m² de la valuación. */
  readonly value: number;
  /** Avisos del barrio, y del barrio con los que lo tocan. */
  readonly own: number;
  readonly zone: number;
};

/** El valor sale más de los barrios de al lado que de avisos propios. */
export function isBorrowed({ own }: Pick<BarrioPrice, "own">): boolean {
  return own < BARRIO_PRICES_PARAMETERS.minOwn;
}

export type BarrioPrices = {
  readonly version: typeof BARRIO_PRICES_VERSION;
  readonly byType: Readonly<
    Partial<Record<BarrioPriceType, Readonly<Record<string, BarrioPrice>>>>
  >;
};

const medianOf = (values: readonly number[]) =>
  quantileSorted(
    [...values].sort((a, b) => a - b),
    0.5,
  );

/** El nivel (log) de cada barrio, contraído hacia los que lo tocan. */
function levelsOf(
  observed: Iterable<{
    readonly barrio: string | null;
    readonly level: number;
  }>,
  neighbors: BarrioNeighbors,
  valueOf: (level: number) => number,
): Readonly<Record<string, BarrioPrice>> {
  const byBarrio = new Map<string, number[]>();
  for (const { barrio, level } of observed) {
    if (barrio === null) continue;
    const list = byBarrio.get(barrio);
    if (list === undefined) byBarrio.set(barrio, [level]);
    else list.push(level);
  }
  const all = [...byBarrio.values()].flat();
  if (all.length === 0) return {};
  const city = medianOf(all);
  const { minOwn, minZone, neighborWeight } = BARRIO_PRICES_PARAMETERS;
  const pull = (values: readonly number[], prior: number) =>
    values.length === 0
      ? prior
      : (medianOf(values) * values.length + prior * neighborWeight) /
        (values.length + neighborWeight);
  const prices: Record<string, BarrioPrice> = {};
  for (const barrio of [
    ...new Set([...byBarrio.keys(), ...neighbors.keys()]),
  ].sort()) {
    const own = byBarrio.get(barrio) ?? [];
    const near = (neighbors.get(barrio) ?? []).flatMap(
      (neighbor) => byBarrio.get(neighbor) ?? [],
    );
    const zone = own.length + near.length;
    if (own.length < minOwn && zone < minZone) continue;
    prices[barrio] = {
      // La zona, a su vez, se acerca a la ciudad si tiene pocos avisos.
      value: Math.round(valueOf(pull(own, pull(near, city)))),
      own: own.length,
      zone,
    };
  }
  return prices;
}

/** Lo que se pide por la misma casa o el mismo departamento en cada barrio. */
export function barrioPricesOf(input: {
  readonly type: ModelledType;
  readonly units: readonly AvmUnit[];
  readonly model: AvmModel;
  readonly neighbors: BarrioNeighbors;
}): Readonly<Record<string, BarrioPrice>> {
  const { units, model, neighbors } = input;
  if (units.length === 0) return {};
  const landValues = units
    .map((unit) => unit.landValue)
    .filter((value): value is number => value !== null && value > 0);
  // La misma tierra para todos: la diferencia queda en el barrio.
  const elsewhere = {
    barrio: null,
    landValue: landValues.length === 0 ? null : medianOf(landValues),
  };
  const standard = STANDARD_PROPERTY[input.type];
  const base = predictLog(model, {
    ...units[0],
    ...standard,
    ...elsewhere,
    propertyType: input.type,
    detailSeen: false,
    month: units
      .map((unit) => unit.month)
      .sort()
      .at(-1)!,
  });
  return levelsOf(
    units.map((unit) => ({
      barrio: unit.barrio,
      level:
        Math.log(unit.usdPerM2) - predictLog(model, { ...unit, ...elsewhere }),
    })),
    BORROWS[input.type] ? neighbors : new Map(),
    (level) => Math.exp(base + level) * standard.areaM2,
  );
}

/** El valor de la tierra de cada barrio, en $/m² de la valuación provincial. */
export function barrioLandValuesOf(
  points: Iterable<{ readonly barrio: string | null; readonly value: number }>,
  neighbors: BarrioNeighbors,
): Readonly<Record<string, BarrioPrice>> {
  return levelsOf(
    [...points]
      .filter(({ value }) => value > 0)
      .map(({ barrio, value }) => ({ barrio, level: Math.log(value) })),
    neighbors,
    Math.exp,
  );
}

/** Cuántos tonos tiene el mapa. */
export const BARRIO_PRICE_STEPS = 5;

export type BarrioPriceRank = BarrioPrice & {
  readonly barrio: string;
  /** 1 es el más caro. */
  readonly rank: number;
  /** De 0, el quinto más barato, a 4, el más caro. */
  readonly step: number;
};

/** Los barrios del más caro al más barato, en cinco grupos iguales. */
export function rankBarrioPrices(
  prices: Readonly<Record<string, BarrioPrice>>,
): readonly BarrioPriceRank[] {
  const sorted = Object.entries(prices).sort(
    ([a, left], [b, right]) =>
      right.value - left.value || (a < b ? -1 : a > b ? 1 : 0),
  );
  return sorted.map(([barrio, price], index) => ({
    ...price,
    barrio,
    rank: index + 1,
    step:
      BARRIO_PRICE_STEPS -
      1 -
      Math.floor((index * BARRIO_PRICE_STEPS) / sorted.length),
  }));
}
