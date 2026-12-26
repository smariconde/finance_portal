import "server-only";

import { readMacroSeries } from "@/modules/macro-series/application/read-macro-series";
import { bcraSeriesKey } from "@/modules/macro-series/domain/bcra-monetary-source";
import { BOND_INDEX_VARIABLES } from "@/modules/macro-series/domain/declared-bcra-series";
import { pointInTimeQuerySchema } from "@/modules/temporal/domain/point-in-time-query";
import {
  indexBook,
  type IndexBook,
  type IndexPoint,
} from "@/modules/wealth/domain/index-book";
import { getMacroSeriesRepository } from "@/server/persistence/get-macro-series-repository";
import { safeErrorSummary } from "@/server/trading/safe-error";

/**
 * El CER, el mayorista y la TAMAR que guarda la Fase 9. Viven en la base de
 * análisis: si no responde, las familias que ajustan quedan sin rendimiento y el
 * resto del catálogo sigue (ADR 0076).
 */
export async function readBondIndexes(now: string): Promise<IndexBook | null> {
  const query = pointInTimeQuerySchema.parse({
    effectiveAt: now,
    knownAt: now,
    revisionPolicy: "as_known",
    knowledgeBasis: "public_availability",
    sourcePolicyVersion: "source-policy-1.0.0",
  });
  const read = async (variableId: number): Promise<IndexPoint[]> => {
    const reading = await readMacroSeries(
      bcraSeriesKey(variableId),
      query,
      getMacroSeriesRepository(),
    );
    return reading.status !== "read"
      ? []
      : reading.points.flatMap((point) =>
          point.value === null
            ? []
            : [{ on: point.periodOn, value: Number(point.value) }],
        );
  };
  try {
    const [cer, wholesale, tamar] = await Promise.all([
      read(BOND_INDEX_VARIABLES.cer),
      read(BOND_INDEX_VARIABLES.wholesale),
      read(BOND_INDEX_VARIABLES.tamar),
    ]);
    return indexBook({ cer, wholesale, tamar });
  } catch (error) {
    console.error("bond indexes read failed", safeErrorSummary(error));
    return null;
  }
}
