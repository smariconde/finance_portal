/**
 * La curva de una familia (`yield-curve-1.0.0`, `F16-04`): cuánto rinde lo
 * parecido a cada plazo, para ver qué emisión queda por encima o por debajo.
 *
 * Recta local ponderada por cercanía sobre el logaritmo de la duration, robusta a
 * emisiones sueltas. No supone una forma: los bonos ley local tienen una joroba que
 * una logarítmica no sigue. Trabaja en `number`: es una ayuda de lectura.
 */
export const YIELD_CURVE_VERSION = "yield-curve-1.0.0";

export type CurvePoint = {
  readonly duration: number;
  readonly tir: number;
};
export type YieldCurve = {
  /** Va del plazo más corto al más largo medidos, sin extrapolar. */
  readonly points: readonly CurvePoint[];
  readonly at: (duration: number) => number;
};

/** Cinco bonos ley extranjera son todos los que hay. */
export const MIN_CURVE_POINTS = 5;
const BANDWIDTH = 0.5;
const ROBUST_ROUNDS = 5;
/** Evita una pendiente enorme cuando un solo vecino tiene peso. */
const RIDGE = 1e-3;
const HUBER = 1.345;
const SEGMENTS = 40;

const medianOf = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)]! +
      sorted[Math.floor(sorted.length / 2)]!) /
    2
  );
};

function fit(issues: readonly CurvePoint[]): (duration: number) => number {
  const xs = issues.map((issue) => Math.log(issue.duration));
  const trust = issues.map(() => 1);
  const at = (duration: number) => {
    const x = Math.log(duration);
    const weights = xs.map(
      (other, index) =>
        trust[index]! * Math.exp(-0.5 * ((other - x) / BANDWIDTH) ** 2),
    );
    const sum = (of: (index: number) => number) =>
      weights.reduce((total, weight, index) => total + weight * of(index), 0);
    const total = sum(() => 1);
    const meanX = sum((index) => xs[index]!) / total;
    const meanY = sum((index) => issues[index]!.tir) / total;
    const slope =
      sum((index) => (xs[index]! - meanX) * (issues[index]!.tir - meanY)) /
      (sum((index) => (xs[index]! - meanX) ** 2) + total * RIDGE);
    return meanY + slope * (x - meanX);
  };
  for (let round = 0; round < ROBUST_ROUNDS; round += 1) {
    const errors = issues.map((issue) =>
      Math.abs(issue.tir - at(issue.duration)),
    );
    const scale = 1.4826 * medianOf(errors);
    if (scale < 1e-9) break;
    errors.forEach((error, index) => {
      trust[index] = Math.min(1, (HUBER * scale) / Math.max(error, 1e-9));
    });
  }
  return at;
}

/**
 * La curva, o `null` si no dice más que un promedio: prevé cada emisión sin
 * haberla visto y su error mediano tiene que ser menor que el de una línea plana.
 */
export function yieldCurve(issues: readonly CurvePoint[]): YieldCurve | null {
  const usable = issues.filter((issue) => issue.duration > 0);
  if (usable.length < MIN_CURVE_POINTS) return null;
  const durations = usable.map((issue) => issue.duration);
  const from = Math.min(...durations);
  const to = Math.max(...durations);
  if (to <= from) return null;
  const without = (index: number) =>
    usable.filter((_, other) => other !== index);
  const curveError = medianOf(
    usable.map((issue, index) =>
      Math.abs(issue.tir - fit(without(index))(issue.duration)),
    ),
  );
  const flatError = medianOf(
    usable.map((issue, index) =>
      Math.abs(issue.tir - medianOf(without(index).map((other) => other.tir))),
    ),
  );
  if (!(curveError < flatError)) return null;
  const at = fit(usable);
  return {
    at,
    points: Array.from({ length: SEGMENTS + 1 }, (_, index) => {
      const duration = from * (to / from) ** (index / SEGMENTS);
      return { duration, tir: at(duration) };
    }),
  };
}
