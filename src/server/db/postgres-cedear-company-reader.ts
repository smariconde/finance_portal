import "server-only";

import {
  and,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  or,
} from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { SP500_SECTOR_TAXONOMY_ID } from "@/modules/classification/domain/sector-taxonomy";
import { normalizeSymbol } from "@/modules/identity/domain/identity-graph";
import type { CedearCompany } from "@/modules/wealth/domain/cedear-company";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

/**
 * La empresa detrás de cada CEDEAR por su símbolo de BYMA (`cedear-company-1.0.0`,
 * `F16-03`): programa vigente → subyacente → su ticker en EE. UU., su sector y si
 * tiene una valuación registrada. El símbolo de BYMA no siempre es el ticker, y
 * por eso pasa por el registro. Un símbolo que llega a dos empresas no resuelve.
 */
export async function readCedearCompanies(
  database: Database,
  symbols: readonly string[],
  now: string,
): Promise<CedearCompany[]> {
  if (symbols.length === 0) return [];
  const at = new Date(now);
  const bymaSymbol = alias(schema.listingSymbols, "byma_symbol");
  const bymaListing = alias(schema.listingVersions, "byma_listing");
  const program = schema.depositaryProgramVersions;
  const listing = alias(schema.listingVersions, "underlying_listing");
  const ticker = alias(schema.listingSymbols, "underlying_symbol");
  const security = schema.securityVersions;
  const sector = schema.classificationAssignments;
  const jobs = schema.valuationJobs;
  const open = (table: {
    readonly supersededAt: AnyPgColumn;
    readonly validTo: AnyPgColumn;
  }) =>
    and(
      isNull(table.supersededAt),
      or(isNull(table.validTo), gt(table.validTo, at)),
    );

  const rows = await database
    .selectDistinct({
      symbol: bymaSymbol.normalizedSymbol,
      ticker: ticker.symbol,
      sectorCode: sector.code,
      sectorLabel: sector.label,
      valued: exists(
        database
          .select({ id: jobs.valuationRunId })
          .from(jobs)
          .where(
            and(
              eq(jobs.ticker, ticker.symbol),
              eq(jobs.status, "completed"),
              isNotNull(jobs.valuationRunId),
            ),
          ),
      ).mapWith(Boolean),
    })
    .from(bymaSymbol)
    .innerJoin(
      bymaListing,
      and(eq(bymaListing.listingId, bymaSymbol.listingId), open(bymaListing)),
    )
    .innerJoin(
      program,
      and(
        eq(program.depositarySecurityId, bymaListing.securityId),
        eq(program.programType, "cedear"),
        open(program),
      ),
    )
    .innerJoin(
      listing,
      and(
        eq(listing.securityId, program.underlyingSecurityId),
        eq(listing.status, "active"),
        eq(listing.quoteCurrency, "USD"),
        open(listing),
      ),
    )
    .innerJoin(
      ticker,
      and(eq(ticker.listingId, listing.listingId), open(ticker)),
    )
    .innerJoin(
      security,
      and(
        eq(security.securityId, program.underlyingSecurityId),
        open(security),
      ),
    )
    .leftJoin(
      sector,
      and(
        eq(sector.subjectId, security.issuerLegalEntityId),
        eq(sector.taxonomyId, SP500_SECTOR_TAXONOMY_ID),
        open(sector),
      ),
    )
    .where(
      and(
        inArray(bymaSymbol.normalizedSymbol, symbols.map(normalizeSymbol)),
        open(bymaSymbol),
      ),
    );

  return symbols.flatMap((symbol) => {
    const found = rows.filter((row) => row.symbol === normalizeSymbol(symbol));
    const [row] = found;
    if (row === undefined || found.length > 1) return [];
    return [
      {
        symbol,
        ticker: row.ticker,
        sector:
          row.sectorCode === null || row.sectorLabel === null
            ? null
            : { code: row.sectorCode, label: row.sectorLabel },
        valued: row.valued,
      },
    ];
  });
}
