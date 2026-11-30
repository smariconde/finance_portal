import "server-only";

import { readMacroSeries } from "@/modules/macro-series/application/read-macro-series";
import { bcraSeriesKey } from "@/modules/macro-series/domain/bcra-monetary-source";
import type { UsdArsRate } from "@/modules/real-estate/application/listing-valuation";
import { pointInTimeQuerySchema } from "@/modules/temporal/domain/point-in-time-query";
import { getMacroSeriesRepository } from "@/server/persistence/get-macro-series-repository";

/** El mayorista del BCRA (Comunicación A 3500, variable 5), guardado por la Fase 9. */
const WHOLESALE_USD = 5;

/**
 * Los tipos de cambio que pasan un precio en pesos a dólares (§10): la serie
 * como se conoce ahora. Sin serie, la lista vacía: cada aviso en pesos queda
 * `fx_unavailable`, nunca convertido con otro tipo.
 */
export async function readUsdArsRates(now: string): Promise<UsdArsRate[]> {
  const reading = await readMacroSeries(
    bcraSeriesKey(WHOLESALE_USD),
    pointInTimeQuerySchema.parse({
      effectiveAt: now,
      knownAt: now,
      revisionPolicy: "as_known",
      knowledgeBasis: "public_availability",
      sourcePolicyVersion: "source-policy-1.0.0",
    }),
    getMacroSeriesRepository(),
  );
  if (reading.status !== "read") return [];
  return reading.points.flatMap((point) =>
    point.value === null
      ? []
      : [{ on: point.periodOn, arsPerUsd: Number(point.value) }],
  );
}
