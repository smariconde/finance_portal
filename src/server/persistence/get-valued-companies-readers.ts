import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { selectPersonalDependency } from "@/modules/configuration/domain/runtime-lock";
import type { ValuedCompaniesDependencies } from "@/modules/valuation/application/read-valued-companies";
import { createPostgresPriceRepository } from "@/server/db/postgres-price-repository";
import { createPostgresSubjectGraphReader } from "@/server/db/postgres-subject-graph-reader";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

type Readers = Pick<ValuedCompaniesDependencies, "prices" | "subjects">;

let readers: Readers | undefined;

/**
 * Los precios y la identidad de la lista de valuaciones (`F15-27`, ADR 0090),
 * sin la caché a propósito: la caché guarda la serie **entera** de cada
 * security y el grafo **entero**, y la lista usa un cierre y un nombre por
 * empresa. Pedir justo eso baja menos en frío que la caché en su primera
 * lectura, y en caliente cuesta lo mismo que preguntar las versiones.
 */
export function getValuedCompaniesReaders(): Readers {
  readers ??= selectPersonalDependency(
    getConfigHealth(process.env).mode,
    "valued-companies",
    () => {
      const database = getRuntimeDatabase();
      return {
        prices: createPostgresPriceRepository(database),
        subjects: createPostgresSubjectGraphReader(database).readSubjects,
      };
    },
  );
  return readers;
}
