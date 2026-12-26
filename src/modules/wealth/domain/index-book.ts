import { subtractDays } from "@/modules/temporal/domain/calendar-date";

import { hasSession } from "./byma-settlement";

/**
 * Los tres índices del BCRA con los que ajusta la deuda en pesos y con qué rezago
 * los mira cada título (`bond-index-1.0.0`, `F16-04`), según sus condiciones de
 * emisión:
 *
 * - CER: diez días hábiles antes de emitir y de pagar;
 * - dólar linked: el mayorista (Com. A 3500) de tres hábiles antes de pagar;
 * - TAMAR: el promedio de bancos privados desde diez hábiles antes de emitir hasta
 *   diez antes de vencer.
 *
 * El CER medido el 2026-12-23 sale igual al que usa IOL a siete decimales.
 */
export const BOND_INDEX_VERSION = "bond-index-1.0.0";

const CER_LAG = 10;
const WHOLESALE_LAG = 3;
const TAMAR_LAG = 10;

export type IndexPoint = { readonly on: string; readonly value: number };
export type IndexSeries = {
  readonly cer: readonly IndexPoint[];
  readonly wholesale: readonly IndexPoint[];
  /** TNA de bancos privados, en porcentaje. */
  readonly tamar: readonly IndexPoint[];
};

export type IndexBook = {
  /** Cuánto creció el CER entre la emisión y la liquidación. */
  readonly cerRatio: (issuedOn: string, settlesOn: string) => number | null;
  /** Pesos por dólar que usaría un pago en esa fecha. */
  readonly wholesaleFor: (settlesOn: string) => number | null;
  /** `null` si falta la TAMAR del período. */
  readonly tamarFor: (
    issuedOn: string,
    settlesOn: string,
    maturesOn: string,
  ) => {
    /** Promedio de lo que ya cuenta al liquidar. */
    readonly soFar: number;
    readonly latest: number;
    /** Promedio de toda la vida si la tasa se queda donde está. */
    readonly wholeLife: number;
  } | null;
};

const next = (date: string) => subtractDays(date, -1);

export function indexBook(series: IndexSeries): IndexBook {
  const byDate = (points: readonly IndexPoint[]) =>
    new Map(points.map((point) => [point.on, point.value]));
  const cer = byDate(series.cer);
  const wholesale = byDate(series.wholesale);
  const published = [...wholesale.keys()].sort();
  const lastPublished = published.at(-1);

  /** Un día con mayorista fue hábil; de ahí en más, el calendario de BYMA. */
  const isBusinessDay = (date: string) =>
    lastPublished !== undefined &&
    (date <= lastPublished ? wholesale.has(date) : hasSession(date));
  const before = (date: string, days: number): string | null => {
    if (published[0] === undefined) return null;
    let day = date;
    for (let left = days; left > 0;) {
      day = subtractDays(day, 1);
      if (day < published[0]) return null;
      if (isBusinessDay(day)) left -= 1;
    }
    return day;
  };
  const valueAt = (values: ReadonlyMap<string, number>, day: string | null) =>
    day === null ? null : (values.get(day) ?? null);

  return {
    cerRatio(issuedOn, settlesOn) {
      const base = valueAt(cer, before(issuedOn, CER_LAG));
      const now = valueAt(cer, before(settlesOn, CER_LAG));
      return base === null || now === null || base <= 0 ? null : now / base;
    },
    wholesaleFor: (settlesOn) =>
      valueAt(wholesale, before(settlesOn, WHOLESALE_LAG)),
    tamarFor(issuedOn, settlesOn, maturesOn) {
      const from = before(issuedOn, TAMAR_LAG);
      const now = before(settlesOn, TAMAR_LAG);
      const until = before(maturesOn, TAMAR_LAG);
      const latest = series.tamar.reduce<IndexPoint | null>(
        (best, point) => (best === null || point.on > best.on ? point : best),
        null,
      );
      if (
        from === null ||
        now === null ||
        until === null ||
        latest === null ||
        latest.on < now ||
        !series.tamar.some((point) => point.on <= from)
      ) {
        return null;
      }
      const counted = series.tamar.filter(
        (point) => point.on >= from && point.on < until,
      );
      const past = counted.filter((point) => point.on < now);
      if (past.length === 0) return null;
      const sum = (points: readonly IndexPoint[]) =>
        points.reduce((total, point) => total + point.value, 0);
      let ahead = 0;
      for (let day = next(latest.on); day < until; day = next(day)) {
        if (isBusinessDay(day)) ahead += 1;
      }
      return {
        soFar: sum(past) / past.length,
        latest: latest.value,
        wholeLife:
          (sum(counted) + ahead * latest.value) / (counted.length + ahead),
      };
    },
  };
}
