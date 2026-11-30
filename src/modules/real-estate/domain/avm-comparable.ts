import type {
  Amenity,
  Condition,
  LegalFlag,
  PropertyType,
} from "./listing-capture";
import { metersBetween } from "./listing-dedup";

/**
 * El valor de referencia de un aviso (`avm-comparable-1.0.0`, ADR 0089
 * Decisión 5, `docs/real-estate/market-model.md` §8): ¿qué pediría por m² un
 * aviso como éste, en su barrio, hoy?
 *
 * **Modelo.** Hedónico sobre `log(USD/m²)` por segmento (tipo × ciudad, sólo
 * venta): ridge con `λ = 1` sobre los atributos estandarizados —log de la
 * superficie, ambientes, baños, cocheras, antigüedad, piso, log del terreno
 * en casas y PH, cada amenity, el estado y cada rasgo legal, el mes— con el
 * intercepto sin penalizar. Un atributo que el aviso no publica toma la media
 * del segmento y prende su indicador «falta», así un `null` nunca se lee como
 * cero. El barrio entra después, como la media de los residuos de sus avisos
 * contraída hacia la ciudad con `n / (n + 30)`; se alterna tres veces con el
 * ridge (backfitting), así un barrio caro no se lo atribuye a los metros.
 *
 * **Banda.** Predictiva y fuera de muestra: los avisos se reparten en diez
 * grupos fijos (FNV-1a de la clave), y cada grupo se predice con el modelo de
 * los otros nueve. Los residuos de esas predicciones dan los cuantiles 25, 50
 * y 75; la banda de un aviso es su predicción fuera de muestra por esos
 * cuantiles, y su percentil es dónde cae su propio residuo entre los demás.
 *
 * **Validación** (owner, 2026-11-30): con días de barrido no hay backtest a 90
 * días; se mide con los grupos que el modelo no vio. Error mediano del p50 y
 * cobertura: para cada grupo, la banda sale de los residuos de los otros y se
 * cuenta qué parte de sus avisos cae entre p25 y p75. Lejos del 50 % por más
 * de 10 puntos, la banda se marca «mal calibrada». El backtest temporal se
 * suma cuando haya 90 días.
 *
 * **Negativa.** Un segmento con menos de 30 unidades no publica banda
 * (`comparable_band_unavailable`, con cuántas faltan).
 *
 * El ajuste es una estimación y corre en `number` (como los indicadores
 * técnicos); lo que sale en dólares se redondea a dólares enteros. Es
 * determinista: el reparto, el orden y el álgebra no dependen del reloj ni del
 * azar.
 */
export const AVM_COMPARABLE_VERSION = "avm-comparable-1.0.0";

export const AVM_PARAMETERS = {
  lambda: 1,
  barrioShrinkK: 30,
  backfitRounds: 3,
  folds: 10,
  minUnits: 30,
  coverageTolerance: 0.1,
  comparables: 8,
  comparableAreaTolerance: 0.3,
} as const;

/** Qué superficie mide el m² de cada tipo (§8). */
export type SurfaceBasis = "covered" | "total" | "land";

export const SURFACE_BASIS: Readonly<Record<PropertyType, SurfaceBasis>> = {
  apartment: "covered",
  office: "covered",
  retail: "covered",
  parking: "covered",
  house: "total",
  ph: "total",
  land: "land",
};

const AMENITIES: readonly Amenity[] = [
  "pool",
  "gym",
  "sum",
  "security",
  "grill",
  "elevator",
  "balcony",
  "garden",
];
const CONDITIONS: readonly Exclude<Condition, "unknown">[] = [
  "new",
  "good",
  "to_renovate",
];
const LEGAL_FLAGS: readonly LegalFlag[] = [
  "credit_eligible",
  "deed",
  "boleto_only",
  "succession",
  "possession",
];

export type AvmUnit = {
  /** La clave del aviso que representa a la unidad (`portal.id`). */
  readonly key: string;
  readonly propertyType: PropertyType;
  /** USD por m² de su base, ya convertido si estaba en pesos. */
  readonly usdPerM2: number;
  readonly priceUsd: number;
  readonly areaM2: number;
  readonly landAreaM2: number | null;
  readonly rooms: number | null;
  readonly bathrooms: number | null;
  readonly parkingSpaces: number | null;
  readonly ageYears: number | null;
  readonly floor: number | null;
  readonly amenities: readonly Amenity[];
  readonly condition: Condition;
  readonly legalFlags: readonly LegalFlag[];
  /** Clave del barrio oficial, o `null` sin ubicación. */
  readonly barrio: string | null;
  /** `YYYY-MM` del precio vigente. */
  readonly month: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
};

// ── Álgebra mínima ──────────────────────────────────────────────────────────

/** Resuelve `A x = b` por eliminación de Gauss con pivoteo parcial. */
export function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, index) => [...row, b[index]]);
  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1)
      if (Math.abs(m[row][column]) > Math.abs(m[pivot][column])) pivot = row;
    if (Math.abs(m[pivot][column]) < 1e-12) throw new Error("singular_system");
    [m[column], m[pivot]] = [m[pivot], m[column]];
    for (let row = 0; row < n; row += 1) {
      if (row === column) continue;
      const factor = m[row][column] / m[column][column];
      if (factor === 0) continue;
      for (let k = column; k <= n; k += 1) m[row][k] -= factor * m[column][k];
    }
  }
  return m.map((row, index) => row[n] / row[index]);
}

/** Cuantil por interpolación lineal (tipo 7) de valores ya ordenados. */
export function quantileSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) throw new Error("empty_quantile");
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function foldOf(key: string): number {
  return fnv1a32(key) % AVM_PARAMETERS.folds;
}

// ── Atributos ───────────────────────────────────────────────────────────────

type RawFeature = (unit: AvmUnit) => number | null;

function featureSpecs(
  units: readonly AvmUnit[],
): readonly { name: string; read: RawFeature }[] {
  const withLand = units.some((unit) => unit.landAreaM2 !== null);
  const months = [...new Set(units.map((unit) => unit.month))].sort();
  return [
    { name: "log_area", read: (unit) => Math.log(unit.areaM2) },
    ...(withLand && units[0]?.propertyType !== "land"
      ? [
          {
            name: "log_land",
            read: (unit: AvmUnit) =>
              unit.landAreaM2 === null ? null : Math.log(unit.landAreaM2),
          },
        ]
      : []),
    { name: "rooms", read: (unit) => unit.rooms },
    { name: "bathrooms", read: (unit) => unit.bathrooms },
    { name: "parking", read: (unit) => unit.parkingSpaces },
    { name: "age", read: (unit) => unit.ageYears },
    { name: "floor", read: (unit) => unit.floor },
    ...AMENITIES.map((amenity) => ({
      name: `amenity_${amenity}`,
      read: (unit: AvmUnit) => (unit.amenities.includes(amenity) ? 1 : 0),
    })),
    ...CONDITIONS.map((condition) => ({
      name: `condition_${condition}`,
      read: (unit: AvmUnit) => (unit.condition === condition ? 1 : 0),
    })),
    ...LEGAL_FLAGS.map((flag) => ({
      name: `legal_${flag}`,
      read: (unit: AvmUnit) => (unit.legalFlags.includes(flag) ? 1 : 0),
    })),
    // El primer mes es la base: un mes solo no agrega columna.
    ...months.slice(1).map((month) => ({
      name: `month_${month}`,
      read: (unit: AvmUnit) => (unit.month === month ? 1 : 0),
    })),
  ];
}

type Design = {
  readonly specs: readonly { name: string; read: RawFeature }[];
  /** Por atributo: media, desvío, y si lleva indicador «falta». */
  readonly scale: readonly { mean: number; sd: number; missing: boolean }[];
};

function designOf(units: readonly AvmUnit[]): Design {
  const specs = featureSpecs(units);
  const scale = specs.map((spec) => {
    const values = units
      .map(spec.read)
      .filter((value): value is number => value !== null);
    const mean =
      values.length === 0
        ? 0
        : values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
      values.length === 0
        ? 0
        : values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
          values.length;
    return {
      mean,
      sd: Math.sqrt(variance),
      missing: values.length > 0 && values.length < units.length,
    };
  });
  return { specs, scale };
}

/** La fila estandarizada de un aviso; un atributo constante no entra. */
function rowOf(design: Design, unit: AvmUnit): number[] {
  const row: number[] = [];
  design.specs.forEach((spec, index) => {
    const { mean, sd, missing } = design.scale[index];
    const value = spec.read(unit);
    if (sd > 0) row.push(((value ?? mean) - mean) / sd);
    if (missing) row.push(value === null ? 1 : 0);
  });
  return row;
}

// ── Ajuste ──────────────────────────────────────────────────────────────────

export type AvmModel = {
  readonly design: Design;
  readonly intercept: number;
  readonly beta: readonly number[];
  /** Efecto contraído por barrio y cuántos avisos lo sostienen. */
  readonly barrios: ReadonlyMap<string, { effect: number; n: number }>;
};

function ridge(rows: number[][], y: number[], lambda: number) {
  const p = rows[0]?.length ?? 0;
  const meanY = y.reduce((sum, value) => sum + value, 0) / y.length;
  if (p === 0) return { intercept: meanY, beta: [] as number[] };
  // Columnas centradas: el intercepto sale de las medias y no se penaliza.
  const means = Array.from(
    { length: p },
    (_, j) => rows.reduce((sum, row) => sum + row[j], 0) / rows.length,
  );
  const a = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const b = new Array<number>(p).fill(0);
  rows.forEach((row, i) => {
    for (let j = 0; j < p; j += 1) {
      const xj = row[j] - means[j];
      b[j] += xj * (y[i] - meanY);
      for (let k = j; k < p; k += 1) a[j][k] += xj * (row[k] - means[k]);
    }
  });
  for (let j = 0; j < p; j += 1) {
    a[j][j] += lambda;
    for (let k = 0; k < j; k += 1) a[j][k] = a[k][j];
  }
  const beta = solveLinear(a, b);
  const intercept =
    meanY - beta.reduce((sum, value, j) => sum + value * means[j], 0);
  return { intercept, beta };
}

export function fitAvm(units: readonly AvmUnit[]): AvmModel {
  if (units.length === 0) throw new Error("avm_without_units");
  const design = designOf(units);
  const rows = units.map((unit) => rowOf(design, unit));
  const y = units.map((unit) => Math.log(unit.usdPerM2));
  let barrioEffect = new Map<string, { effect: number; n: number }>();
  let fit = { intercept: 0, beta: [] as number[] };
  for (let round = 0; round < AVM_PARAMETERS.backfitRounds; round += 1) {
    const adjusted = y.map(
      (value, i) =>
        value - (barrioEffect.get(units[i].barrio ?? "")?.effect ?? 0),
    );
    fit = ridge(rows, adjusted, AVM_PARAMETERS.lambda);
    const sums = new Map<string, { sum: number; n: number }>();
    units.forEach((unit, i) => {
      if (unit.barrio === null) return;
      const residual =
        y[i] -
        fit.intercept -
        fit.beta.reduce((sum, value, j) => sum + value * rows[i][j], 0);
      const current = sums.get(unit.barrio) ?? { sum: 0, n: 0 };
      sums.set(unit.barrio, { sum: current.sum + residual, n: current.n + 1 });
    });
    barrioEffect = new Map(
      [...sums].map(([barrio, { sum, n }]) => [
        barrio,
        { effect: (sum / n) * (n / (n + AVM_PARAMETERS.barrioShrinkK)), n },
      ]),
    );
  }
  return { design, ...fit, barrios: barrioEffect };
}

/** `log(USD/m²)` que el modelo espera para un aviso. */
export function predictLog(model: AvmModel, unit: AvmUnit): number {
  const row = rowOf(model.design, unit);
  return (
    model.intercept +
    model.beta.reduce((sum, value, j) => sum + value * row[j], 0) +
    (unit.barrio === null ? 0 : (model.barrios.get(unit.barrio)?.effect ?? 0))
  );
}

// ── Segmento: fuera de muestra, banda y validación ─────────────────────────

export type AvmBand = {
  readonly p25: number;
  readonly p50: number;
  readonly p75: number;
};

export type AvmUnitReading = {
  readonly key: string;
  /** USD/m², enteros. */
  readonly bandPerM2: AvmBand;
  /** USD por la superficie del aviso, enteros. */
  readonly bandTotal: AvmBand;
  /** Dónde cae el precio pedido entre los residuos de los demás, 0–100. */
  readonly percentile: number;
  readonly barrioUnits: number;
  readonly barrioShrunk: boolean;
};

export type AvmSegment =
  | {
      readonly status: "published";
      readonly version: typeof AVM_COMPARABLE_VERSION;
      readonly propertyType: PropertyType;
      readonly surfaceBasis: SurfaceBasis;
      readonly n: number;
      readonly window: { readonly from: string; readonly to: string };
      readonly validation: {
        readonly method: "out_of_sample_folds";
        readonly folds: number;
        /** Error absoluto porcentual mediano del p50, fracción. */
        readonly medianAbsError: number;
        /** Fracción de los no vistos dentro de p25–p75. */
        readonly coverage: number;
        readonly miscalibrated: boolean;
      };
      readonly units: ReadonlyMap<string, AvmUnitReading>;
      /**
       * El modelo ajustado con todo el segmento y los cuantiles de los
       * residuos fuera de muestra: lo que `predictBand` necesita para un
       * aviso que no existe (la misma casa terminada, un departamento nuevo).
       */
      readonly model: AvmModel;
      readonly residualQuantiles: AvmBand;
    }
  | {
      readonly status: "comparable_band_unavailable";
      readonly version: typeof AVM_COMPARABLE_VERSION;
      readonly propertyType: PropertyType;
      readonly n: number;
      readonly missing: number;
    };

const round = (value: number) => Math.round(value);

/** Mal calibrada: la cobertura p25–p75 se aleja del 50 % por más de 10 puntos. */
export function isMiscalibrated(coverage: number): boolean {
  // En puntos enteros de una décima de punto, así 0,4 y 0,6 no caen por redondeo.
  return (
    Math.round(Math.abs(coverage - 0.5) * 1000) >
    AVM_PARAMETERS.coverageTolerance * 1000
  );
}

export function readSegment(input: {
  readonly propertyType: PropertyType;
  readonly units: readonly AvmUnit[];
  /** Fechas de la primera y la última observación del segmento. */
  readonly window: { readonly from: string; readonly to: string };
}): AvmSegment {
  const units = [...input.units].sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
  if (units.length < AVM_PARAMETERS.minUnits) {
    return {
      status: "comparable_band_unavailable",
      version: AVM_COMPARABLE_VERSION,
      propertyType: input.propertyType,
      n: units.length,
      missing: AVM_PARAMETERS.minUnits - units.length,
    };
  }

  // Predicción fuera de muestra de cada aviso.
  const oos = new Map<string, number>();
  const fold = new Map(units.map((unit) => [unit.key, foldOf(unit.key)]));
  for (let f = 0; f < AVM_PARAMETERS.folds; f += 1) {
    const held = units.filter((unit) => fold.get(unit.key) === f);
    if (held.length === 0) continue;
    const model = fitAvm(units.filter((unit) => fold.get(unit.key) !== f));
    for (const unit of held) oos.set(unit.key, predictLog(model, unit));
  }
  const residual = new Map(
    units.map((unit) => [
      unit.key,
      Math.log(unit.usdPerM2) - oos.get(unit.key)!,
    ]),
  );
  const allResiduals = [...residual.values()].sort((a, b) => a - b);
  const q = {
    p25: quantileSorted(allResiduals, 0.25),
    p50: quantileSorted(allResiduals, 0.5),
    p75: quantileSorted(allResiduals, 0.75),
  };

  // Cobertura honesta: la banda de cada grupo sale de los residuos de los otros.
  let inside = 0;
  for (let f = 0; f < AVM_PARAMETERS.folds; f += 1) {
    const others = units
      .filter((unit) => fold.get(unit.key) !== f)
      .map((unit) => residual.get(unit.key)!)
      .sort((a, b) => a - b);
    if (others.length === 0) continue;
    const low = quantileSorted(others, 0.25);
    const high = quantileSorted(others, 0.75);
    for (const unit of units) {
      if (fold.get(unit.key) !== f) continue;
      const value = residual.get(unit.key)!;
      if (value >= low && value <= high) inside += 1;
    }
  }
  const coverage = inside / units.length;
  const absErrors = units
    .map((unit) =>
      Math.abs(unit.usdPerM2 / Math.exp(oos.get(unit.key)! + q.p50) - 1),
    )
    .sort((a, b) => a - b);

  const full = fitAvm(units);
  const readings = new Map<string, AvmUnitReading>();
  for (const unit of units) {
    const center = oos.get(unit.key)!;
    const own = residual.get(unit.key)!;
    const below = allResiduals.filter((value) => value < own).length;
    const equal = allResiduals.filter((value) => value === own).length - 1;
    const percentile =
      allResiduals.length <= 1
        ? 50
        : round(((below + equal / 2) / (allResiduals.length - 1)) * 100);
    const perM2 = {
      p25: round(Math.exp(center + q.p25)),
      p50: round(Math.exp(center + q.p50)),
      p75: round(Math.exp(center + q.p75)),
    };
    const barrio =
      unit.barrio === null ? undefined : full.barrios.get(unit.barrio);
    readings.set(unit.key, {
      key: unit.key,
      bandPerM2: perM2,
      bandTotal: {
        p25: round(Math.exp(center + q.p25) * unit.areaM2),
        p50: round(Math.exp(center + q.p50) * unit.areaM2),
        p75: round(Math.exp(center + q.p75) * unit.areaM2),
      },
      percentile,
      barrioUnits: barrio?.n ?? 0,
      barrioShrunk: (barrio?.n ?? 0) < AVM_PARAMETERS.barrioShrinkK,
    });
  }

  return {
    status: "published",
    version: AVM_COMPARABLE_VERSION,
    propertyType: input.propertyType,
    surfaceBasis: SURFACE_BASIS[input.propertyType],
    n: units.length,
    window: input.window,
    validation: {
      method: "out_of_sample_folds",
      folds: AVM_PARAMETERS.folds,
      medianAbsError: quantileSorted(absErrors, 0.5),
      coverage,
      miscalibrated: isMiscalibrated(coverage),
    },
    units: readings,
    model: full,
    residualQuantiles: q,
  };
}

/**
 * La banda de un aviso hipotético con el modelo del segmento entero y los
 * residuos fuera de muestra (`F13-08`): la misma casa con otro estado, o un
 * departamento a estrenar en el barrio de un lote. No es la banda fuera de
 * muestra de un aviso publicado, que sale de los modelos sin su grupo.
 */
export function predictBand(
  segment: Extract<AvmSegment, { status: "published" }>,
  unit: AvmUnit,
): { readonly perM2: AvmBand; readonly total: AvmBand } {
  const center = predictLog(segment.model, unit);
  const q = segment.residualQuantiles;
  const perM2 = {
    p25: Math.exp(center + q.p25),
    p50: Math.exp(center + q.p50),
    p75: Math.exp(center + q.p75),
  };
  return {
    perM2: {
      p25: round(perM2.p25),
      p50: round(perM2.p50),
      p75: round(perM2.p75),
    },
    total: {
      p25: round(perM2.p25 * unit.areaM2),
      p50: round(perM2.p50 * unit.areaM2),
      p75: round(perM2.p75 * unit.areaM2),
    },
  };
}

// ── Comparables a la vista ──────────────────────────────────────────────────

export type Comparable = {
  readonly key: string;
  readonly distanceM: number | null;
  readonly sameBarrio: boolean;
  readonly usdPerM2: number;
  readonly priceUsd: number;
  readonly areaM2: number;
  /** En qué difiere del aviso, en códigos. */
  readonly differences: readonly (
    "rooms" | "bathrooms" | "condition" | "age" | "parking"
  )[];
};

/**
 * Los ocho más cercanos del mismo segmento con superficie dentro de ±30 %:
 * por distancia entre pines; sin pin, los del mismo barrio primero. Empates por
 * diferencia de superficie y después por clave.
 */
export function nearestComparables(
  subject: AvmUnit,
  units: readonly AvmUnit[],
): readonly Comparable[] {
  const tolerance = AVM_PARAMETERS.comparableAreaTolerance;
  return units
    .filter(
      (unit) =>
        unit.key !== subject.key &&
        unit.propertyType === subject.propertyType &&
        Math.abs(unit.areaM2 - subject.areaM2) <= tolerance * subject.areaM2,
    )
    .map((unit) => {
      const distanceM =
        subject.latitude === null ||
        subject.longitude === null ||
        unit.latitude === null ||
        unit.longitude === null
          ? null
          : round(
              metersBetween(
                subject.latitude,
                subject.longitude,
                unit.latitude,
                unit.longitude,
              ),
            );
      const differences: Comparable["differences"][number][] = [];
      if (
        subject.rooms !== null &&
        unit.rooms !== null &&
        subject.rooms !== unit.rooms
      )
        differences.push("rooms");
      if (
        subject.bathrooms !== null &&
        unit.bathrooms !== null &&
        subject.bathrooms !== unit.bathrooms
      )
        differences.push("bathrooms");
      if (subject.condition !== unit.condition) differences.push("condition");
      if (
        subject.ageYears !== null &&
        unit.ageYears !== null &&
        Math.abs(subject.ageYears - unit.ageYears) >= 10
      )
        differences.push("age");
      if (
        subject.parkingSpaces !== null &&
        unit.parkingSpaces !== null &&
        subject.parkingSpaces > 0 !== unit.parkingSpaces > 0
      )
        differences.push("parking");
      return {
        key: unit.key,
        distanceM,
        sameBarrio: subject.barrio !== null && subject.barrio === unit.barrio,
        usdPerM2: round(unit.usdPerM2),
        priceUsd: round(unit.priceUsd),
        areaM2: unit.areaM2,
        differences,
        sortArea: Math.abs(unit.areaM2 - subject.areaM2),
      };
    })
    .sort((a, b) => {
      if (a.distanceM !== null && b.distanceM !== null)
        if (a.distanceM !== b.distanceM) return a.distanceM - b.distanceM;
      if ((a.distanceM === null) !== (b.distanceM === null))
        return a.distanceM === null ? 1 : -1;
      if (a.sameBarrio !== b.sameBarrio) return a.sameBarrio ? -1 : 1;
      if (a.sortArea !== b.sortArea) return a.sortArea - b.sortArea;
      return a.key < b.key ? -1 : 1;
    })
    .slice(0, AVM_PARAMETERS.comparables)
    .map(({ sortArea: _sortArea, ...comparable }) => {
      void _sortArea;
      return comparable;
    });
}

// ── Descuento de cierre ─────────────────────────────────────────────────────

/**
 * `closing-discount-1.0.0`: el precio publicado no es el de cierre. Se muestra
 * con 0, 5 y 10 % menos; la mediana de 0 % de Mudafy (noviembre de 2026) es la
 * de una sola inmobiliaria.
 */
export const CLOSING_DISCOUNT_VERSION = "closing-discount-1.0.0";
export const CLOSING_DISCOUNTS = [0, 0.05, 0.1] as const;

export function closingPrices(
  priceUsd: number,
): readonly { readonly discount: number; readonly priceUsd: number }[] {
  return CLOSING_DISCOUNTS.map((discount) => ({
    discount,
    priceUsd: round(priceUsd * (1 - discount)),
  }));
}
