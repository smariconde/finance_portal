import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import {
  identifierAssignmentSchema,
  legalEntitySchema,
  listingSchema,
  listingSymbolSchema,
} from "@/modules/identity/domain/identity-graph";
import type { SubjectGraph } from "@/modules/valuation/application/read-valuation-result";
import type { ValuedSubject } from "@/modules/valuation/application/read-valued-companies";

import * as schema from "./schema";
import { toTemporalFields } from "./temporal-row";

type Database = PostgresJsDatabase<typeof schema>;

export type SubjectGraphReader = {
  readSubjects(subjects: readonly ValuedSubject[]): Promise<SubjectGraph>;
};

/**
 * Nombre, mercado, símbolo y CIK de las empresas de la lista de valuaciones
 * (`F15-27`, ADR 0090): la lista leía el grafo entero, unas 500 empresas, para
 * nombrar unas treinta. Trae todas las versiones de esos sujetos, no sólo las
 * vigentes: el corte de cada corrida decide en memoria.
 */
export function createPostgresSubjectGraphReader(
  database: Database,
): SubjectGraphReader {
  return {
    async readSubjects(subjects) {
      const entityIds = [
        ...new Set(subjects.map((subject) => subject.legalEntityId)),
      ];
      const listingIds = [
        ...new Set(
          subjects.flatMap((subject) =>
            subject.listingId === null ? [] : [subject.listingId],
          ),
        ),
      ];
      if (entityIds.length === 0)
        return {
          legalEntities: [],
          listings: [],
          listingSymbols: [],
          identifierAssignments: [],
        };

      const [entities, listings, symbols, assignments] = await Promise.all([
        database
          .select()
          .from(schema.legalEntityVersions)
          .where(inArray(schema.legalEntityVersions.legalEntityId, entityIds)),
        listingIds.length === 0
          ? []
          : database
              .select()
              .from(schema.listingVersions)
              .where(inArray(schema.listingVersions.listingId, listingIds)),
        listingIds.length === 0
          ? []
          : database
              .select()
              .from(schema.listingSymbols)
              .where(inArray(schema.listingSymbols.listingId, listingIds)),
        database
          .select()
          .from(schema.identifierAssignments)
          .where(
            and(
              eq(schema.identifierAssignments.subjectType, "legal_entity"),
              inArray(schema.identifierAssignments.subjectId, entityIds),
            ),
          ),
      ]);

      return {
        legalEntities: entities.map((row) =>
          legalEntitySchema.parse({ ...row, ...toTemporalFields(row) }),
        ),
        listings: listings.map((row) =>
          listingSchema.parse({ ...row, ...toTemporalFields(row) }),
        ),
        listingSymbols: symbols.map((row) =>
          listingSymbolSchema.parse({ ...row, ...toTemporalFields(row) }),
        ),
        identifierAssignments: assignments.map((row) =>
          identifierAssignmentSchema.parse({
            ...row,
            ...toTemporalFields(row),
          }),
        ),
      };
    },
  };
}
