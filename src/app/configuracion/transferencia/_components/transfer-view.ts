import type { TransferMonthReading } from "@/modules/database-transfer/domain/transfer-month";

/** Cómo va el mes contra la meta de 3,5 GB y el límite de 5 GB. */
export type TransferPace =
  "early" | "within_target" | "over_target" | "over_limit";

export function transferPaceOf(reading: TransferMonthReading): TransferPace {
  if (reading.usedBytes >= reading.limitBytes) return "over_limit";
  if (reading.projectedBytes === null) return "early";
  if (reading.projectedBytes > reading.limitBytes) return "over_limit";
  if (reading.projectedBytes > reading.targetBytes) return "over_target";
  return "within_target";
}

/** Una posición sobre el límite del mes, en porcentaje acotado a [0, 100]. */
export function meterPct(bytes: number, limitBytes: number): number {
  return Math.min(100, Math.max(0, (bytes / limitBytes) * 100));
}

/**
 * La escala de las barras por día: el día más alto o el ritmo del límite,
 * lo que sea mayor, así la marca del límite siempre entra en la celda.
 */
export function dayScale(reading: TransferMonthReading): {
  readonly maxBytes: number;
  readonly targetPerDay: number;
  readonly limitPerDay: number;
} {
  const limitPerDay = reading.limitBytes / reading.daysInMonth;
  const targetPerDay = reading.targetBytes / reading.daysInMonth;
  const maxBytes = Math.max(
    limitPerDay,
    ...reading.days.map((day) => day.bytes ?? 0),
  );
  return { maxBytes, targetPerDay, limitPerDay };
}

const MB = 1_000_000;

/** «123,4 MB» debajo de 1 GB, «1,23 GB» desde ahí; decimal como Neon. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1000 * MB)
    return `${(bytes / (1000 * MB)).toLocaleString("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} GB`;
  return `${(bytes / MB).toLocaleString("es-AR", {
    minimumFractionDigits: bytes < 10 * MB ? 1 : 0,
    maximumFractionDigits: bytes < 10 * MB ? 1 : 0,
  })} MB`;
}
