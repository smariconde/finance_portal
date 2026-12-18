/**
 * La transferencia de la base en el mes (`F15-05`,
 * [ADR 0090](../../../../docs/architecture/adr/0090-database-transfer-budget.md)).
 *
 * Neon cobra en el plan free 5 GB de transferencia por mes calendario UTC y
 * suspende la base al pasarlos. El portal guarda lo que bajó cada día
 * (`database_transfer_days`) y de eso sale cuánto va del mes, a qué ritmo, y
 * cuándo avisar. Es lo que mide el runtime: un comando corrido a mano contra
 * Neon no pasa por acá, y por eso el número de Neon puede ser mayor.
 */
export const DATABASE_TRANSFER_MONTH_VERSION = "database-transfer-month-1.0.0";

/** El límite del plan free: 5 GB, en decimal como los cuenta Neon. */
export const FREE_PLAN_MONTHLY_TRANSFER_BYTES = 5_000_000_000;

/** La meta del owner para volver al free: 3,5 GB a 30 días (`F15-05`). */
export const MONTHLY_TRANSFER_TARGET_BYTES = 3_500_000_000;

/** Se avisa una vez por mes al cruzar cada uno (porcentaje del límite). */
export const TRANSFER_ALERT_THRESHOLDS = [70, 90] as const;
export type TransferAlertThreshold = (typeof TRANSFER_ALERT_THRESHOLDS)[number];

const DAY_MS = 86_400_000;

/** `aaaa-mm` del instante, en UTC. */
export function transferMonthOf(instant: string): string {
  return new Date(instant).toISOString().slice(0, 7);
}

/** `aaaa-mm-dd` del instante, en UTC. */
export function transferDayOf(instant: string): string {
  return new Date(instant).toISOString().slice(0, 10);
}

export type TransferDay = {
  readonly day: string;
  readonly bytes: number;
  readonly requests: number;
};

/** Un día del mes leído: `null` antes de que existiera el contador. */
export type TransferMonthDay = {
  readonly day: string;
  readonly bytes: number | null;
  readonly requests: number | null;
};

export type TransferMonthReading = {
  readonly version: typeof DATABASE_TRANSFER_MONTH_VERSION;
  readonly month: string;
  /** Lo contado en el mes, desde `countedFrom`. */
  readonly usedBytes: number;
  /**
   * El primer día del mes con contador: el 1.º, o el día en que empezó a
   * contar. Antes no hay dato, y eso no es cero.
   */
  readonly countedFrom: string;
  /** `false` si el contador empezó con el mes ya andando. */
  readonly wholeMonth: boolean;
  readonly limitBytes: number;
  readonly targetBytes: number;
  /** Lo usado sobre el límite, en porcentaje. */
  readonly usedPct: number;
  /** Días contados (desde `countedFrom` hasta ahora), con fracción. */
  readonly elapsedDays: number;
  readonly daysInMonth: number;
  /**
   * Un mes entero al ritmo de lo contado: el promedio por día por los días
   * del mes. Con el mes entero contado es la proyección a fin de mes; con
   * el contador nuevo, el ritmo que se compara con la meta. `null` en las
   * primeras seis horas: una sola vista fría proyectaría un mes entero.
   */
  readonly projectedBytes: number | null;
  readonly projectedPct: number | null;
  /**
   * Cada día del mes hasta hoy: cero el que no tuvo lecturas, `null` el que
   * es anterior al contador.
   */
  readonly days: readonly TransferMonthDay[];
};

const MIN_ELAPSED_FOR_PROJECTION_DAYS = 0.25;

function pct(bytes: number, of: number): number {
  return Math.round((bytes / of) * 1000) / 10;
}

/**
 * El mes de `now` leído desde lo guardado por día. `firstCountedDay` es el
 * primer día que el contador registró, de cualquier mes; `null` si nunca
 * contó, y entonces todo el mes es contado desde hoy.
 */
export function readTransferMonth(input: {
  readonly now: string;
  readonly days: readonly TransferDay[];
  readonly firstCountedDay: string | null;
}): TransferMonthReading {
  const now = new Date(input.now);
  const month = transferMonthOf(input.now);
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const daysInMonth = Math.round((end - start) / DAY_MS);
  const monthStart = new Date(start).toISOString().slice(0, 10);
  const today = transferDayOf(input.now);
  const first = input.firstCountedDay ?? today;
  const countedFrom =
    first <= monthStart ? monthStart : first > today ? today : first;
  const countedStart = Date.parse(`${countedFrom}T00:00:00Z`);
  const elapsedDays = Math.max(0, (now.getTime() - countedStart) / DAY_MS);
  const byDay = new Map(
    input.days
      .filter((day) => day.day.startsWith(month))
      .map((day) => [day.day, day]),
  );
  const length = Math.min(
    daysInMonth,
    Math.floor((now.getTime() - start) / DAY_MS) + 1,
  );
  const days = Array.from({ length }, (_, index): TransferMonthDay => {
    const day = new Date(start + index * DAY_MS).toISOString().slice(0, 10);
    if (day < countedFrom) return { day, bytes: null, requests: null };
    return byDay.get(day) ?? { day, bytes: 0, requests: 0 };
  });
  const usedBytes = days.reduce((sum, day) => sum + (day.bytes ?? 0), 0);
  const projectedBytes =
    elapsedDays < MIN_ELAPSED_FOR_PROJECTION_DAYS
      ? null
      : Math.round((usedBytes / elapsedDays) * daysInMonth);
  return {
    version: DATABASE_TRANSFER_MONTH_VERSION,
    month,
    usedBytes,
    countedFrom,
    wholeMonth: countedFrom === monthStart,
    limitBytes: FREE_PLAN_MONTHLY_TRANSFER_BYTES,
    targetBytes: MONTHLY_TRANSFER_TARGET_BYTES,
    usedPct: pct(usedBytes, FREE_PLAN_MONTHLY_TRANSFER_BYTES),
    elapsedDays,
    daysInMonth,
    projectedBytes,
    projectedPct:
      projectedBytes === null
        ? null
        : pct(projectedBytes, FREE_PLAN_MONTHLY_TRANSFER_BYTES),
    days,
  };
}

/** Los umbrales que lo usado del mes alcanzó, de menor a mayor. */
export function thresholdsReached(
  monthBytes: number,
): readonly TransferAlertThreshold[] {
  return TRANSFER_ALERT_THRESHOLDS.filter(
    (threshold) =>
      monthBytes >= (FREE_PLAN_MONTHLY_TRANSFER_BYTES * threshold) / 100,
  );
}

function gigabytes(bytes: number): string {
  return (bytes / 1e9).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** El mensaje de Telegram de un umbral: cifra, límite y qué hacer. */
export function transferAlertMessage(input: {
  readonly threshold: TransferAlertThreshold;
  readonly month: string;
  readonly monthBytes: number;
}): string {
  const icon = input.threshold >= 90 ? "🔴" : "🟠";
  return [
    `${icon} <b>Base de datos: ${input.threshold} % de la transferencia del mes</b>`,
    `${gigabytes(input.monthBytes)} de ${gigabytes(FREE_PLAN_MONTHLY_TRANSFER_BYTES)} GB en ${input.month}.`,
    input.threshold >= 90
      ? "Al llegar a 5 GB Neon suspende la base hasta el mes que viene."
      : "Mirá Configuración → Transferencia para ver qué la consume.",
  ].join("\n");
}
