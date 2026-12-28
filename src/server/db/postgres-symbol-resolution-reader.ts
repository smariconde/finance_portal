import "server-only";

import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { SymbolResolutionGraph } from "@/modules/trading/domain/position-context";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

export type SymbolResolutionReader = {
  readSymbolGraph(): Promise<SymbolResolutionGraph>;
};

/** Un techo que falla en vez de truncar, como `loadState`. */
const ROW_LIMIT = 50_000;

const iso = (value: Date) => value.toISOString();
const isoOrNull = (value: Date | null) => value?.toISOString() ?? null;

/**
 * Lo que `resolvePositionIdentity` lee del grafo (`F10-15`, ADR 0090): el
 * calendario de earnings leía el grafo entero (~1,67 MB en cada instancia
 * nueva) para resolver símbolos. Trae todas las versiones —el corte decide en
 * memoria— pero sólo las columnas que la resolución usa, y de los listings
 * sólo los activos en dólares: el dominio filtra fila por fila por esas dos
 * columnas, así que filtrar antes no cambia la respuesta.
 */
export function createPostgresSymbolResolutionReader(
  database: Database,
): SymbolResolutionReader {
  return {
    async readSymbolGraph() {
      const [listingRows, symbolRows, securityRows, programRows] =
        await Promise.all([
          database
            .select({
              listingId: schema.listingVersions.listingId,
              securityId: schema.listingVersions.securityId,
              status: schema.listingVersions.status,
              quoteCurrency: schema.listingVersions.quoteCurrency,
              validFrom: schema.listingVersions.validFrom,
              validTo: schema.listingVersions.validTo,
              availableAt: schema.listingVersions.availableAt,
              supersededAt: schema.listingVersions.supersededAt,
              recordedAt: schema.listingVersions.recordedAt,
            })
            .from(schema.listingVersions)
            .where(
              and(
                eq(schema.listingVersions.status, "active"),
                eq(schema.listingVersions.quoteCurrency, "USD"),
              ),
            )
            .limit(ROW_LIMIT + 1),
          database
            .select({
              listingId: schema.listingSymbols.listingId,
              symbol: schema.listingSymbols.symbol,
              validFrom: schema.listingSymbols.validFrom,
              validTo: schema.listingSymbols.validTo,
              availableAt: schema.listingSymbols.availableAt,
              supersededAt: schema.listingSymbols.supersededAt,
              recordedAt: schema.listingSymbols.recordedAt,
            })
            .from(schema.listingSymbols)
            .limit(ROW_LIMIT + 1),
          database
            .select({
              securityId: schema.securityVersions.securityId,
              issuerLegalEntityId: schema.securityVersions.issuerLegalEntityId,
              validFrom: schema.securityVersions.validFrom,
              validTo: schema.securityVersions.validTo,
              availableAt: schema.securityVersions.availableAt,
              supersededAt: schema.securityVersions.supersededAt,
              recordedAt: schema.securityVersions.recordedAt,
            })
            .from(schema.securityVersions)
            .limit(ROW_LIMIT + 1),
          database
            .select({
              programType: schema.depositaryProgramVersions.programType,
              depositarySecurityId:
                schema.depositaryProgramVersions.depositarySecurityId,
              underlyingSecurityId:
                schema.depositaryProgramVersions.underlyingSecurityId,
              validFrom: schema.depositaryProgramVersions.validFrom,
              validTo: schema.depositaryProgramVersions.validTo,
              availableAt: schema.depositaryProgramVersions.availableAt,
              supersededAt: schema.depositaryProgramVersions.supersededAt,
              recordedAt: schema.depositaryProgramVersions.recordedAt,
            })
            .from(schema.depositaryProgramVersions)
            .where(eq(schema.depositaryProgramVersions.programType, "adr"))
            .limit(ROW_LIMIT + 1),
        ]);
      for (const [table, rows] of [
        ["listing_versions", listingRows],
        ["listing_symbols", symbolRows],
        ["security_versions", securityRows],
        ["depositary_program_versions", programRows],
      ] as const) {
        if (rows.length > ROW_LIMIT) {
          throw new Error(
            `symbol resolution read of ${table} exceeded its limit of ${ROW_LIMIT} rows`,
          );
        }
      }
      const times = (row: {
        validFrom: Date;
        validTo: Date | null;
        availableAt: Date;
        supersededAt: Date | null;
        recordedAt: Date;
      }) => ({
        validFrom: iso(row.validFrom),
        validTo: isoOrNull(row.validTo),
        availableAt: iso(row.availableAt),
        supersededAt: isoOrNull(row.supersededAt),
        recordedAt: iso(row.recordedAt),
      });
      return {
        listings: listingRows.map((row) => ({
          listingId: row.listingId,
          securityId: row.securityId,
          status: row.status,
          quoteCurrency: row.quoteCurrency,
          ...times(row),
        })),
        listingSymbols: symbolRows.map((row) => ({
          listingId: row.listingId,
          symbol: row.symbol,
          ...times(row),
        })),
        securities: securityRows.map((row) => ({
          securityId: row.securityId,
          issuerLegalEntityId: row.issuerLegalEntityId,
          ...times(row),
        })),
        depositaryPrograms: programRows.map((row) => ({
          programType: row.programType,
          depositarySecurityId: row.depositarySecurityId,
          underlyingSecurityId: row.underlyingSecurityId,
          ...times(row),
        })),
      };
    },
  };
}
